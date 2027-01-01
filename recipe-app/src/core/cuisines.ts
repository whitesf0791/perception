/** Quick cuisine filters. Small cuisines are folded into a country or region, so that every button has recipes behind it. */
const ASIAN = ['chinese', 'japanese', 'thai', 'vietnamese', 'filipino', 'indonesian', 'korean', 'indian', 'mughlai'];
export const CUISINE_GROUPS: [key: string, label: string, also: string[]][] = [
  ['american', 'American', ['cajun']],
  ['italian', 'Italian', []],
  ['mexican', 'Mexican', ['yucatecan']],
  ['chinese', 'Chinese', []],
  ['indian', 'Indian', ['mughlai']],
  ['french', 'French', []],
  ['japanese', 'Japanese', []],
  ['greek', 'Greek', ['cypriot']],
  ['spanish', 'Spanish', []],
  ['thai', 'Thai', []],
  ['asian', 'All Asian', ASIAN],
  ['middle-eastern', 'Middle Eastern', ['turkish', 'lebanese', 'israeli', 'palestinian', 'syrian', 'persian', 'egyptian', 'mesopotamian']],
  ['latin-american', 'Latin American', ['mexican', 'yucatecan', 'brazilian', 'argentinian', 'peruvian', 'venezuelan', 'dominican', 'caribbean', 'jamaican']],
  ['british', 'British and Irish', ['english', 'scottish', 'irish']],
  ['german', 'German, Austrian, Swiss', ['austrian', 'swiss']],
  ['eastern-european', 'Eastern European', ['russian', 'ukrainian', 'polish', 'hungarian', 'romanian', 'bulgarian', 'croatian', 'serbian', 'georgian', 'uzbek']],
  ['nordic', 'Nordic', ['danish', 'finnish', 'swedish', 'norwegian']],
  ['portuguese', 'Portuguese', []],
  ['dutch', 'Dutch and Belgian', ['belgian']],
  ['australian', 'Australian and New Zealand', ['new-zealand']],
  ['canadian', 'Canadian', ['quebec']],
  ['african', 'African', ['tunisian', 'moroccan', 'egyptian', 'ethiopian', 'tanzanian']],
];
const GROUP = new Map(CUISINE_GROUPS.map(([key, , also]) => [key, new Set([key, ...also])]));

/** `=greek` is that one cuisine exactly, as chosen in the full list. Without `=` it is a button. */
export const cuisineFits = (own: string[], picked: string[]) =>
  picked.length === 0 || picked.some((p) => (p.startsWith('=') ? own.includes(p.slice(1)) : own.some((c) => GROUP.get(p)?.has(c))));
