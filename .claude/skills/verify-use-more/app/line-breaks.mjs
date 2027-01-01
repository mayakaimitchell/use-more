const SHY = '\u00ad', NB_HYPHEN = '\u2011'

export const SHOWN = 3

export const LINE_BREAKS = [
  { name: 'CJK', lang: 'ja', width: '10em', lines: ['春夏秋冬東西南北山川', '海空花鳥風月雨雪雲星', '森林田畑村町道橋駅港', '朝昼夕夜今昔前後左右', '赤青黄'] },
  { name: 'CJK sentence', lang: 'ja', width: '10em', lines: ['港を出た船は静かな海', '甲板では誰も話さない', '灯りだけ揺れていた。', '夜明けに島が見えたが', 'まだ遠い'] },
  { name: 'CJK and Latin', lang: 'ja', width: '9.75em', lines: ['私達のshipは今朝出', '港をcrewが見送った', '甲板でbookを読む人', '夜明けにisleが見え', 'た'] },
  { name: 'CJK emoji', lang: 'ja', width: '10em', lines: ['春夏秋冬東西南北山𠮷', '海空花鳥風月雨雪雲星', '森林田畑村町道橋駅𠮷', '👨‍👩‍👧朝昼夕'] },
  { name: 'Soft hyphens', lang: 'en', width: '12ch', lines: [`counter${SHY}`, `revolution${SHY}`, `aries mis${SHY}`, `understand${SHY}`, 'ing'] },
  { name: 'Hard hyphens', lang: 'en', width: '12ch', lines: ['a well-', 'thought-out ', 'state-of-', 'the-art ', 'solution'] },
  { name: 'Long hyphenated word', lang: 'en', width: '12ch', lines: ['one-two-', 'three-four-', 'five-six-', 'seven-eight-', 'nine'] },
  { name: 'Non-breaking hyphens', lang: 'en', width: '12ch', lines: [`a well${NB_HYPHEN}off `, `man${NB_HYPHEN}of${NB_HYPHEN}war `, 'is a ', `one${NB_HYPHEN}off${NB_HYPHEN}job `, 'here'] },
]
