/**
 * Cliente das ferramentas do agente Python (revisa-preco/api.py, POST /ferramentas/{nome}).
 * O chat do painel tem o próprio loop com o Claude; daqui ele só usa a base de normas do agente.
 * `npm run dev` sobe o serviço e define REVISA_PRECO_URL.
 */
const PRAZO_MS = 15_000;

export async function chamarFerramentaPython(
  nome: string,
  entrada: Record<string, unknown>,
): Promise<{ conteudo: unknown; erro?: boolean }> {
  const base = process.env.REVISA_PRECO_URL?.trim().replace(/\/+$/, "");
  if (!base)
    return {
      conteudo: {
        erro: "Base de normas indisponível: o serviço do agente (REVISA_PRECO_URL) não está configurado.",
      },
      erro: true,
    };
  const headers: Record<string, string> = { "content-type": "application/json" };
  const token = process.env.REVISA_PRECO_TOKEN?.trim();
  if (token) headers.authorization = `Bearer ${token}`;
  try {
    const r = await fetch(`${base}/ferramentas/${encodeURIComponent(nome)}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ entrada }),
      signal: AbortSignal.timeout(PRAZO_MS),
      cache: "no-store",
    });
    const json = (await r.json().catch(() => null)) as Record<string, unknown> | null;
    if (!r.ok || !json)
      return { conteudo: { erro: `Serviço do agente respondeu HTTP ${r.status}.` }, erro: true };
    return { conteudo: json, erro: "erro" in json };
  } catch (e) {
    console.error("[chat] agente Python", e);
    return {
      conteudo: { erro: "Não consegui falar com o serviço do agente (base de normas)." },
      erro: true,
    };
  }
}
