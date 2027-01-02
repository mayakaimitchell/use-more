const SHY = '\u00ad'

export const SHOWN = 2

export const SCREEN_READER = [
  { name: 'Soft hyphen at the cut', lines: ['a quiet ', `counter${SHY}`, 'revolution ', 'began'], read: 'a quiet counter' },
  { name: 'Soft hyphen mid-line', lines: ['quite a few ', `mis${SHY}take was `, 'made here ', 'today'], read: 'quite a few mistake was' },
  { name: 'No soft hyphen', lines: ['quite a few ', 'mistake was ', 'made here ', 'today'], read: 'quite a few mistake was' },
]
