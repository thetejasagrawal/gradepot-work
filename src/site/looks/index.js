// The five recipes as the site shows them, in the order of the tables in looks.bin. The .cook files beside this one
// are the source: the pictures, the tables, the drawings and the downloads all come from them.
import { save } from '../save'
import sodium from './sodium-dusk-2383.cook?raw'
import golden from './golden-daylight-400.cook?raw'
import silver from './silver-noir-enr.cook?raw'
import editorial from './editorial-clean-portrait.cook?raw'
import emerald from './neon-emerald-stylized.cook?raw'

const TEXTS = [sodium, golden, silver, editorial, emerald]
const FILES = ['sodium-dusk-2383', 'golden-daylight-400', 'silver-noir-enr', 'editorial-clean-portrait', 'neon-emerald-stylized']

export const COOKS = TEXTS.map((text) => JSON.parse(text))
export const saveCook = (i) => save(`${FILES[i]}.cook`, TEXTS[i])
// the settings of one step, e.g. step(COOKS[0], 'split_tone').shadow_chroma
export const step = (cook, type) => cook.graph.nodes.find((n) => n.type === type)?.params
