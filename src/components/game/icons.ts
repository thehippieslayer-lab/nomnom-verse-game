// The legend crops (docs/nomnom/graph/icons, cut by scripts/kg-icons.mjs), served as assets: the symbols the faces print.
const ICONS = import.meta.glob<string>("../../../docs/nomnom/graph/icons/*.png", { eager: true, query: "?url", import: "default" });

export const iconUrl = (id: string): string | undefined => ICONS[`../../../docs/nomnom/graph/icons/${id}.png`];

/** A gene's printed symbol. */
export const geneIcon = (gene: string): string | undefined => iconUrl(`gene-${gene}`);
