import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'

const SIDEBAR_SECTION_LAYOUT_PATTERN: RegExp = /\.sidebar-section\s*\{[^}]*flex:\s*0 0 auto;/
const SIDEBAR_SCROLL_PATTERN: RegExp = /\.sidebar\s*\{[^}]*overflow-y:\s*auto;/

describe('sidebar layout', () => {
  it('keeps content sections in document flow and scrolls overflowing content', async () => {
    const styles: string = await readFile(new URL('../../styles.css', import.meta.url), 'utf8')

    expect(styles).toMatch(SIDEBAR_SECTION_LAYOUT_PATTERN)
    expect(styles).toMatch(SIDEBAR_SCROLL_PATTERN)
  })
})
