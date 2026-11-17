import { createReadStream } from "node:fs"

/**
 * Stream a file (optionally a byte range) as a web body. Video players cancel range requests often;
 * Readable.toWeb can still enqueue after the cancel ("Controller is already closed"), so this
 * adapter stops reading on cancel/abort and ignores late chunks.
 */
export function fileBody(
  filePath: string,
  signal: AbortSignal,
  range?: { start: number; end: number },
): ReadableStream<Uint8Array> {
  const file = createReadStream(filePath, range)
  let done = false
  const stop = () => {
    done = true
    file.destroy()
  }

  return new ReadableStream<Uint8Array>({
    start(controller) {
      if (signal.aborted) stop()
      else signal.addEventListener("abort", stop, { once: true })
      file.on("data", (chunk) => {
        if (done) return
        try {
          controller.enqueue(chunk as Buffer)
        } catch {
          return stop()
        }
        if ((controller.desiredSize ?? 1) <= 0) file.pause()
      })
      file.on("end", () => {
        if (done) return
        done = true
        try {
          controller.close()
        } catch {}
      })
      file.on("error", (err) => {
        if (done) return
        done = true
        try {
          controller.error(err)
        } catch {}
      })
      file.on("close", () => signal.removeEventListener("abort", stop))
    },
    pull() {
      if (!done) file.resume()
    },
    cancel: stop,
  })
}
