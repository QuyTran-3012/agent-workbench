-- ```flow blocks ("Step :: description" per line) become numbered step cards.
local alias = { ts = 'typescript', tsx = 'typescript', jsx = 'javascript', vue = 'html' }

local function inlines(text)
  local doc = pandoc.read(text, 'gfm')
  return doc.blocks[1] and doc.blocks[1].content or pandoc.Inlines{}
end

function CodeBlock(el)
  local lang = el.classes[1]
  if lang ~= 'flow' then
    if alias[lang] then el.classes[1] = alias[lang] end
    return el
  end
  local items = {}
  for line in el.text:gmatch('[^\n]+') do
    local name, desc = line:match('^%s*(.-)%s*::%s*(.*)$')
    local blocks = { pandoc.Plain{ pandoc.Strong(inlines(name or line)) } }
    if desc and desc ~= '' then blocks[#blocks + 1] = pandoc.Plain(inlines(desc)) end
    items[#items + 1] = blocks
  end
  return pandoc.Div({ pandoc.OrderedList(items) }, pandoc.Attr('', { 'flow' }))
end
