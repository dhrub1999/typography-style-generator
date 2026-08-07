import { describe, expect, it } from 'vitest'
import { NAMESPACE, VALID_NAMESPACE } from './storage'

describe('shared plugin data namespace', () => {
  it('uses only the characters Figma accepts', () => {
    // Figma rejects anything outside alphanumerics, `_` and `.` at the call, so
    // a hyphen here throws on first load — and because the startup reads used to
    // be built inline, that one throw hid the fonts and variables too.
    expect(NAMESPACE).toMatch(VALID_NAMESPACE)
  })

  it('rejects the hyphenated spelling that caused the failure', () => {
    expect('typography-style-generator').not.toMatch(VALID_NAMESPACE)
  })
})
