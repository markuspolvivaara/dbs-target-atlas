import type { ApproachRef } from './approaches';

const doi = (d: string) => `https://doi.org/${d}`;

/**
 * The papers the Sources page's account of how skull base v3 is built cites, not any card's claims: the tentorium's free
 * edge, drawn by rule round the midbrain (pipeline/skullbase_v3_tentorium.py, free_edge()). Young 2018's incisural plane
 * (from the Galenic venous confluence to the base of the dorsum sellae) gives the edge's height beside the midbrain; Rai
 * 2018's review, that the free margin runs forward to the anterior clinoid processes, gives where it ends in front.
 * Both read in their open full text (PMC5866870, PMC6168052); the details are Europe PMC's.
 */
export const SB_METHOD_REFS: ApproachRef[] = [
  { id: 'young2018', pmid: '29713529', pmcid: 'PMC5866870', shortLabel: 'Young 2018', url: doi('10.1155/2018/6862739'),
    citation: 'Young SJ, Quisling RG, Bidari S, Sanghvi TS. An objective study of anatomic shifts in intracranial hypotension using four anatomic planes. Radiol Res Pract. 2018;2018:6862739. doi:10.1155/2018/6862739.' },
  { id: 'rai2018', pmid: '30305987', pmcid: 'PMC6168052', shortLabel: 'Rai 2018', url: doi('10.7759/cureus.3079'),
    citation: 'Rai R, Iwanaga J, Shokouhi G, Oskouian RJ, Tubbs RS. The tentorium cerebelli: a comprehensive review including its anatomy, embryology, and surgical techniques. Cureus. 2018;10(7):e3079. doi:10.7759/cureus.3079.' },
];
