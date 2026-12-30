/**
 * Project name and sections, in one place so the project can be renamed later
 * by editing this file (plus the static <title> tags in index.html and each section's index.html).
 */
export const BRAND = {
  name: 'Open Neuroanatomy Atlas',
  tagline: 'Interactive 3D neuroanatomy for teaching, built from published atlases and open imaging data.',
  repo: 'https://github.com/markuspolvivaara/dbs-target-atlas',
} as const;

export interface Section {
  id: 'dbs' | 'tracts' | 'skullbase' | 'cortex' | 'spine' | 'skullbase-v1' | 'skullbase-ct' | 'brainstem' | 'ventricles' | 'vascular'
    | 'dissection';
  name: string;
  /** a shorter name for the header's section chip on a phone (below 600 px), where the full one leaves the page tabs
   * no room (the dissection's: the review's UI-3); left out, the name */
  short?: string;
  /** path from the site root */
  path: string;
  status: 'live' | 'soon';
  summary: string;
  /** an earlier version of a section, kept for comparison: listed apart, under Alternative versions */
  alt?: boolean;
  /**
   * a module still being built: listed apart, under Beta (home page and section menu), after the others, and marked
   * Beta on its own page. To take a module out of the Beta set, delete this field (HANDOFF.md, "The Beta set").
   */
  beta?: boolean;
}

export const SECTIONS: Section[] = [
  // from the more basic to the more specialised; the spine, anatomically apart, last
  {
    id: 'cortex', name: 'Cortical anatomy', path: 'cortex/', status: 'live',
    summary: 'The gyri and sulci of the cerebral cortex (Destrieux parcellation) on a template brain: lateral, medial, basal and insular views, the pial surface and an inflated one that opens the sulci, with the lobes, borders and names of every label.',
  },
  {
    id: 'tracts', name: 'White-matter tracts', path: 'tracts/', status: 'live',
    summary: 'Core, extended and posterior fossa white-matter tracts in 3D (language, visual, motor, limbic, cerebellar and brainstem) with their course, connections, function and surgical relevance, for tumour and epilepsy surgery teaching.',
  },
  {
    id: 'skullbase', name: 'Skull base', path: 'skullbase/', status: 'live',
    summary: 'The skull base of one adult CT: its foramina with the cranial nerves through them, its own vessels, a real ear in each temporal bone, surgical views (pterional, orbitozygomatic, lateral supraorbital, interhemispheric, Kawase, subtemporal, retrosigmoid, far lateral, telovelar, endonasal) with the brain moved by sliders, and tumours graded on them.',
  },
  {
    id: 'brainstem', name: 'Brainstem', path: 'brainstem/', status: 'live',
    summary: 'The midbrain, pons and medulla in MNI space with cranial nerves III–XII, the cranial nerve and arousal network nuclei, the long tracts, four syndromes with the lesion drawn and what it takes, and the published safe entry zones for brainstem surgery, each with its borders, approaches and sources.',
  },
  {
    id: 'ventricles', name: 'Ventricles', path: 'ventricles/', status: 'live',
    summary: 'The ventricular system of one CT, from the lateral ventricles through the foramina of Monro, the third ventricle and the aqueduct to the fourth, and a frontal ventriculostomy simulated on it: Kocher’s point found on this skull, the four freehand trajectories, whether each reaches the ventricle and how deep, beside their published accuracy.',
  },
  {
    id: 'vascular', name: 'Vascular', path: 'vascular/', status: 'live',
    summary: 'The cerebral arteries and veins of one CT angiogram, with aneurysms at their commonest sites, arteriovenous malformations of Spetzler–Martin grades I, III and V with their feeding arteries and draining veins, a dural fistula and direct and indirect carotid-cavernous fistulas drawn onto them, and a 3D angiogram that fills them in turn.',
  },
  {
    id: 'dbs', name: 'DBS targets', path: 'dbs/', status: 'live',
    summary: 'Deep brain stimulation targets for movement disorders and epilepsy: nuclei, the tracts thought to carry the effect, published sweet spots, imaging and a lead model.',
  },
  {
    id: 'spine', name: 'Spine', path: 'spine/', status: 'live',
    summary: 'Surgical anatomy of the spine from one adult CT, by region and level: vertebrae, discs, the spinal canal and the nerve roots, the vertebral artery and the neck, a virtual screw, and the craniocervical junction with its measurements.',
  },
  // earlier versions of the skull base, kept for comparison (each page switches to the others)
  {
    id: 'skullbase-v1', name: 'Skull base v1', path: 'skullbase-v1/', status: 'live', alt: true,
    summary: 'Cranial bones with their labelled foramina and landmarks, the cranial nerves, arteries and dural sinuses, in a cut-away 3D model: what passes where around the sella, orbit apex, petrous apex and foramen magnum. The first version: one model throughout (Z-Anatomy).',
  },
  {
    id: 'skullbase-ct', name: 'Skull base v2', path: 'skullbase-ct/', status: 'live', alt: true,
    summary: 'The skull base from a real head CT angiogram: the CT’s own bone with its foramina, the patient’s own arteries and veins (circle of Willis with both communicating arteries) from expert labels, and the cranial nerves and landmark names fitted onto it from the first model. The second version, before the anatomy was made to fit the CT.',
  },
  // modules still being built, under Beta (after the others, whatever their order here)
  {
    id: 'dissection', name: 'Skull base dissection', short: 'Dissection', path: 'dissection/', status: 'live', beta: true,
    summary: 'A step-by-step companion to a cadaver dissection lab, on the skull base model: four approaches in 25 steps (the extradural anterior clinoidectomy and the Kawase anterior petrosectomy supine, the retrosigmoid and the far lateral approach prone), with what to find and what is at risk in each.',
  },
];

/**
 * The sections in the three groups the home page and the section menu list: the modules, the alternative versions of a
 * module, and the Beta set (a section is in one group only; a beta section is never in the first).
 */
export function sectionGroups(list: readonly Section[] = SECTIONS): { main: Section[]; alt: Section[]; beta: Section[] } {
  return {
    main: list.filter((s) => !s.alt && !s.beta),
    alt: list.filter((s) => s.alt && !s.beta),
    beta: list.filter((s) => s.beta),
  };
}

/**
 * Relative path from the current page to the site root, set per page with
 * <meta name="site-root" content="../">. Assets and section links resolve against it,
 * so the site works from any sub-path (GitHub Pages project URL, later a custom domain).
 */
export const SITE_ROOT: string =
  (typeof document !== 'undefined' && document.querySelector<HTMLMetaElement>('meta[name="site-root"]')?.content) || './';

/** Each folder of public/assets, and each file directly in it, with a short hash of its contents (vite.config.ts). */
declare const __ASSET_VERSIONS__: Record<string, string> | undefined;
export const ASSET_VERSIONS: Record<string, string> = typeof __ASSET_VERSIONS__ === 'undefined' ? {} : __ASSET_VERSIONS__;

/**
 * The address of a shared asset ('assets/spine/sp_l3.glb'): at the site root (public/assets), whichever section page
 * loads it, with its folder's version as a query (?v=…). A mesh keeps its file name when its contents change; its
 * address does not, so a server may let browsers keep a versioned address for as long as it likes.
 */
export function assetUrl(rel: string): string {
  const v = ASSET_VERSIONS[/^assets\/([^/?#]+)/.exec(rel)?.[1] ?? ''];
  return SITE_ROOT + rel + (v ? `?v=${v}` : '');
}
