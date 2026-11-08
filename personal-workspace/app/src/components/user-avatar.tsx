import { cn } from "@/lib/utils"

export function UserAvatar({
  name,
  image,
  className,
}: {
  name: string
  image: string | null
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-sm font-semibold text-primary-foreground select-none",
        className
      )}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- validated inline data URL, next/image adds nothing here
        <img src={image} alt="" className="size-full object-cover" />
      ) : (
        (name.trim()[0] ?? "?").toLocaleUpperCase()
      )}
    </span>
  )
}
