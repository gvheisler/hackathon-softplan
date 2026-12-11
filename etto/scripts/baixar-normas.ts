/**
 * Baixa a Lei 14.133/2021 do Planalto para data/normas (texto vigente, por artigo).
 * Uso: npm run normas
 * Depois, versione o arquivo gerado para o deploy não depender do Planalto.
 */
import fs from "node:fs";
import path from "node:path";

import { baixarLei, lerFontes, montarBase } from "../src/server/normas/index.ts";

const pasta = path.join(process.cwd(), "data", "normas");
const lei = lerFontes(pasta).find((f) => f.id === "lei_14133");
if (!lei?.url) throw new Error("fontes.json sem a lei_14133");

const texto = await baixarLei(lei.url, AbortSignal.timeout(60_000));
fs.writeFileSync(path.join(pasta, lei.arquivo), texto);

const base = montarBase(lerFontes(pasta), pasta);
const porFonte = new Map<string, number>();
for (const t of base.indice.trechos) porFonte.set(t.fonte, (porFonte.get(t.fonte) ?? 0) + 1);
for (const [fonte, n] of porFonte) console.log(`${fonte}: ${n} trechos`);
