import type { Claim, Note } from './schema';

/**
 * Four brainstem syndromes: what each card says, sign by sign, and the lesion drawn for it (pipeline/brainstem_lesions.py).
 * The texts were approved by the project's owner on 29 December 2026; every sentence was checked against the open full
 * text of the papers it cites (references.ts). What each shape cuts is measured (data/generated/bs-lesions.json), and
 * syndromeProblems() holds the card and the shape to each other, both ways.
 */
export type SignSide = 'same' | 'opposite' | 'both' | 'none';
export type SyndromeId = 'weber' | 'benedikt' | 'millard_gubler' | 'locked_in';

/** One row of a card's table: a sign, and the structures its loss (or keeping) rests on. */
export interface SignRow {
  id: string;
  sign: string;
  /** the side of the body, compared with the side of the lesion */
  side: SignSide;
  /** lost: the lesion causes the sign. kept, varies: what the drawn lesion spares, with what is kept or varies because of it */
  state: 'lost' | 'kept' | 'varies';
  /** the structures lit with the row; none where the site draws none (the label says so) */
  ids: string[];
  label: string;
  /** how constant the sign is, where a source says so */
  often?: string;
  refIds: string[];
}

export interface BsSyndrome {
  id: SyndromeId;
  name: string;
  /** the part of the brainstem */
  level: string;
  /** the lesion's structure */
  lesion: string;
  /** one lesion across the midline: no side to choose */
  midline: boolean;
  line: Claim;
  what: Claim[];
  rows: SignRow[];
  often: Claim[];
  cause: Claim[];
  spares: { ids: string[]; claim: Claim }[];
  /** which definition is followed, where the sources differ */
  note: Claim[];
  /** the lesion's place and size (measured on it) */
  drawing: Note;
  /** what the shape cuts that no row names */
  also: { ids: string[]; text: string; refIds: string[] } | null;
}

/** Said on every card, in sight. */
export const LESION_NOTE = 'The shape is an illustration drawn by rule, not a patient’s lesion. Real lesions differ in size and place, and so do the signs.';

export const SYNDROMES: BsSyndrome[] = [
  {
    id: 'weber', name: 'Weber’s syndrome', level: 'midbrain', lesion: 'bs_lesion_weber', midline: false,
    line: { text: 'A third-nerve palsy on the side of the lesion with weakness of the opposite arm and leg, from a lesion at the front of the midbrain.', refIds: ['ruchalski2012'] },
    what: [
      { text: 'Hermann Weber described it in 1863, in a patient with a haemorrhage in the left cerebral peduncle.', refIds: ['hassan2022'] },
      { text: 'The lesion cuts the fibres of the third nerve on their way forwards through the midbrain, and the motor fibres in the cerebral peduncle beside them.', refIds: ['carvalho2020', 'ruchalski2012'] },
    ],
    rows: [
      { id: 'eye', sign: 'Eye turned down and out, drooping lid, double vision', side: 'same', state: 'lost',
        ids: ['bs_cn_oculomotor_nerve'],
        label: 'Oculomotor nerve (III), its fibres inside the midbrain',
        refIds: ['ruchalski2012'] },
      { id: 'pupil', sign: 'Large pupil that reacts poorly to light', side: 'same', state: 'lost',
        ids: ['bs_cn_oculomotor_nerve'],
        label: 'Oculomotor nerve (III), the parasympathetic fibres that run with it',
        often: 'not always: the pupil was spared in two of the three cases read here',
        refIds: ['carvalho2020', 'ruchalski2012', 'hassan2022', 'hatgaonkar2024', 'parija2018'] },
      { id: 'limbs', sign: 'Weak arm and leg', side: 'opposite', state: 'lost',
        ids: ['wm_cst'],
        label: 'Corticospinal tract, in the cerebral peduncle',
        refIds: ['ruchalski2012', 'carvalho2020'] },
      { id: 'face', sign: 'Weak lower face', side: 'opposite', state: 'lost',
        ids: ['wm_cbt'],
        label: 'Corticobulbar tract, in the cerebral peduncle',
        refIds: ['ruchalski2012'] },
      { id: 'rigidity', sign: 'Rigidity, as in parkinsonism', side: 'opposite', state: 'lost',
        ids: ['snc', 'snr'],
        label: 'Substantia nigra (in part)',
        often: 'possible, not part of the definition',
        refIds: ['ruchalski2012'] },
    ],
    often: [
      { text: 'No source read here says how often the syndrome itself occurs. How often weakness does: in a series of forty patients, quoted by Zedde 2022, infarcts of the midbrain alone at the front near the midline gave none, and those further out gave a definite hemiparesis in 30 %.', refIds: ['zedde2022'] },
    ],
    cause: [
      { text: 'Usually an infarct in the territory of the branches near the midline of the posterior cerebral artery or the basilar artery.', refIds: ['ruchalski2012', 'hassan2022'] },
      { text: 'Less often a haemorrhage, an aneurysm, a tumour or demyelination.', refIds: ['hassan2022'] },
    ],
    spares: [
      { ids: ['rn', 'wm_drtt', 'wm_scp'],
        claim: { text: 'Red nucleus and the superior cerebellar peduncle’s fibres: no tremor and no ataxia. When the lesion reaches back into them, involuntary movements or ataxia are added (Benedikt’s syndrome, below).', refIds: ['carvalho2020', 'ruchalski2012'] } },
      { ids: ['bs_n_oculomotor'],
        claim: { text: 'Oculomotor nucleus: the other eye is normal. A lesion of the nucleus itself also weakens the other eye’s superior rectus and makes both lids droop.', refIds: ['carvalho2020'] } },
      { ids: ['wm_ml', 'bs_t_stt'],
        claim: { text: 'Medial lemniscus and spinothalamic tract, which carry feeling and lie further back and to the side.', refIds: ['ruchalski2012'] } },
    ],
    note: [
      { text: 'The sources agree on the two signs but not on the details. One letter asks for a complete third-nerve palsy with the pupil, and for hemiplegia, before the name is used; two of the cases read here were called Weber’s syndrome with a normal pupil.', refIds: ['finsterer2022', 'hassan2022', 'hatgaonkar2024'] },
      { text: 'One source puts the infarct near the midline, another further out at the front or side.', refIds: ['ruchalski2012', 'carranza2025'] },
      { text: 'Some name the oculomotor nucleus as well as the nerve’s fibres. Here the fibres are cut and the nucleus is spared.', refIds: ['ruchalski2012', 'hatgaonkar2024'] },
    ],
    drawing: { text: 'A rounded lesion in the front of the midbrain, about 14 mm across, 14 mm from front to back and 7 mm high. It starts just outside the midline and stops in front of the superior cerebellar peduncle and below the red nucleus.', refIds: [] },
    also: { ids: ['bs_aan_vta'],
      text: 'It also touches part of the ventral tegmental area, round the third nerve’s fibres. No source read here ties a sign of this syndrome to it.',
      refIds: [] },
  },
  {
    id: 'benedikt', name: 'Benedikt’s syndrome', level: 'midbrain', lesion: 'bs_lesion_benedikt', midline: false,
    line: { text: 'A third-nerve palsy on the side of the lesion, with weakness and with tremor, other involuntary movements or ataxia on the opposite side, from a lesion that takes the red nucleus and part of the cerebral peduncle.', refIds: ['carranza2025'] },
    what: [
      { text: 'Moritz Benedikt described it in 1889, in three patients.', refIds: ['carranza2025', 'adhikari2022'] },
      { text: 'Charcot held that the tremor sets it apart from Weber’s syndrome.', refIds: ['adhikari2022'] },
    ],
    rows: [
      { id: 'eye', sign: 'Eye turned down and out, drooping lid', side: 'same', state: 'lost',
        ids: ['bs_cn_oculomotor_nerve'],
        label: 'Oculomotor nerve (III), its fibres inside the midbrain',
        refIds: ['carvalho2020', 'adhikari2022'] },
      { id: 'pupil', sign: 'Large pupil that does not react to light', side: 'same', state: 'lost',
        ids: ['bs_cn_oculomotor_nerve'],
        label: 'Oculomotor nerve (III), the parasympathetic fibres that run with it',
        often: 'not always',
        refIds: ['adhikari2022', 'ruchalski2012'] },
      { id: 'tremor', sign: 'Coarse tremor at rest, in posture and in action (Holmes tremor); sometimes chorea or athetosis', side: 'opposite', state: 'lost',
        ids: ['rn', 'wm_drtt', 'snc', 'snr'],
        label: 'Red nucleus and the pathways through and beside it: dentato-rubro-thalamic tract, substantia nigra (its pars reticulata in part)',
        often: 'often late: 1 week to 5 years after the lesion in 36 published Holmes tremors',
        refIds: ['carvalho2020', 'adhikari2022', 'joutsa2019', 'basile2021'] },
      { id: 'ataxia', sign: 'Limb ataxia', side: 'opposite', state: 'lost',
        ids: ['wm_drtt', 'rn'],
        label: 'Superior cerebellar peduncle’s fibres that have already crossed (dentato-rubro-thalamic tract) and red nucleus',
        refIds: ['ruchalski2012', 'adhikari2022', 'carranza2025'] },
      { id: 'limbs', sign: 'Weak arm and leg', side: 'opposite', state: 'lost',
        ids: ['wm_cst'],
        label: 'Corticospinal tract, its inner part in the cerebral peduncle',
        often: 'left out of one of the definitions read here',
        refIds: ['ruchalski2012', 'carranza2025', 'carvalho2020'] },
      { id: 'face', sign: 'Weak lower face', side: 'opposite', state: 'lost',
        ids: ['wm_cbt'],
        label: 'Corticobulbar tract, beside the corticospinal tract in the cerebral peduncle',
        often: 'follows from the drawing, which cuts these fibres; the definitions read here do not name it (one published patient had a passing facial deviation at the start)',
        refIds: ['ruchalski2012', 'adhikari2022'] },
    ],
    often: [
      { text: 'In published series of infarcts of the midbrain alone it was the least common of the named syndromes: two major series had no case.', refIds: ['carranza2025'] },
      { text: 'What causes the tremor is not settled. The lesions that gave a Holmes tremor lay in many places, but all were connected to one circuit that includes the red nucleus, the thalamus and the cerebellum.', refIds: ['joutsa2019'] },
    ],
    cause: [
      { text: 'An infarct or a haemorrhage in the territory of the posterior cerebral or basilar artery.', refIds: ['adhikari2022'] },
      { text: 'A review found 14 published cases: 6 strokes from ischaemia, 4 haemorrhages, 3 from compression. Published cases do not show how common each cause is.', refIds: ['beucler2021'] },
    ],
    spares: [
      { ids: ['bs_n_oculomotor'],
        claim: { text: 'Oculomotor nucleus: the other eye is normal (see Weber’s syndrome).', refIds: ['carvalho2020'] } },
      { ids: ['wm_ml', 'bs_t_stt'],
        claim: { text: 'Medial lemniscus and spinothalamic tract: feeling is kept, as in the published case whose scan guided this shape.', refIds: ['adhikari2022'] } },
    ],
    note: [
      { text: 'Definitions differ. Here the syndrome includes the weakness. One list leaves it out and names only the third nerve’s palsy and the involuntary movements.', refIds: ['ruchalski2012', 'carvalho2020'] },
      { text: 'One case report says that the cerebral peduncle was spared in the original and later cases, and yet explains the weakness by the peduncle.', refIds: ['adhikari2022'] },
      { text: 'The same eye palsy with ataxia but without weakness is Claude’s syndrome. Two of the sources put that ataxia on the opposite side; one puts it on the side of the lesion.', refIds: ['carranza2025', 'ruchalski2012', 'carvalho2020'] },
    ],
    drawing: { text: 'Rounded bodies melted into one: one round the red nucleus and the third nerve’s fibres, one in the inner part of the cerebral peduncle; about 14 mm across, 11 mm from front to back and 14 mm high. In a published case the infarct measured about 10 × 7 mm on the scan, from the red nucleus into the peduncle (Adhikari 2022); the drawn shape is larger, so that it reaches the corticospinal tract, and cuts it only in part of its width.', refIds: ['adhikari2022'] },
    also: { ids: ['bs_aan_vta', 'bs_t_ctt', 'wm_scp', 'wm_rst'],
      text: 'It also takes the ventral tegmental area, many of the reticulospinal tract’s lines and part of the central tegmental tract; no source read here ties a sign of this syndrome to these three. And it cuts part of the superior cerebellar peduncle’s lines that the site draws without their crossing. The peduncle belongs to the ataxia row: its fibres cross below the red nucleus, so a lesion here gives ataxia on the opposite side, while one source gives a lesion of the peduncle ataxia on the same side.',
      refIds: ['carranza2025', 'ruchalski2012', 'carvalho2020'] },
  },
  {
    id: 'millard_gubler', name: 'Millard–Gubler syndrome', level: 'lower pons', lesion: 'bs_lesion_millard_gubler', midline: false,
    line: { text: 'Weakness of the whole half of the face and of turning the eye outwards on the side of the lesion, with weakness of the opposite arm and leg, from a lesion at the front of the lower pons.', refIds: ['patel2023', 'ayele2021'] },
    what: [
      { text: 'Millard (1855) and Gubler (1856) described facial palsy with paralysis of the opposite side of the body as a sign of haemorrhage in the pons.', refIds: ['ceballos2019'] },
      { text: 'The lesion cuts the fibres of the seventh and sixth nerves inside the pons, and the corticospinal tract in front of them before it crosses.', refIds: ['carvalho2020', 'patel2023'] },
    ],
    rows: [
      { id: 'face', sign: 'Upper and lower face weak', side: 'same', state: 'lost',
        ids: ['bs_cn_facial_nerve'],
        label: 'Facial nerve (VII), its fibres inside the pons',
        refIds: ['carvalho2020', 'patel2023'] },
      { id: 'eye', sign: 'Eye does not turn outwards, double vision', side: 'same', state: 'lost',
        ids: ['bs_cn_abducens_nerve'],
        label: 'Abducens nerve (VI), its fibres inside the pons',
        often: 'in most of the definitions read here; “occasionally” in one',
        refIds: ['carvalho2020', 'ceballos2019', 'li2019'] },
      { id: 'limbs', sign: 'Weak arm and leg', side: 'opposite', state: 'lost',
        ids: ['wm_cst'],
        label: 'Corticospinal tract, in the base of the pons',
        refIds: ['carvalho2020', 'patel2023'] },
      { id: 'speech', sign: 'Slurred speech, trouble swallowing', side: 'none', state: 'lost',
        ids: ['wm_cbt'],
        label: 'Corticobulbar tract, in the base of the pons',
        often: 'in some patients',
        refIds: ['carvalho2020', 'li2019'] },
      { id: 'ataxia', sign: 'Limb ataxia', side: 'opposite', state: 'lost',
        ids: ['wm_mcp'],
        label: 'Corticopontine and pontocerebellar fibres in the base of the pons; only the middle cerebellar peduncle’s fibres are drawn there (in part)',
        often: 'in some patients; the sources disagree on the side',
        refIds: ['zedde2022', 'ayele2021', 'carvalho2020'] },
    ],
    often: [
      { text: 'Not every patient has all three main signs. All three were present in an infarct listed by Li 2019 and in a child with a parasitic cyst; a small infarct further back gave the facial palsy without the other two, and another infarct gave the facial and sixth-nerve palsies without weakness of the limbs.', refIds: ['li2019', 'prasad2012', 'patel2023'] },
    ],
    cause: [
      { text: 'An infarct in the territory of the basilar artery’s branches to the pons (paramedian and short circumferential), a haemorrhage or a mass.', refIds: ['carvalho2020', 'beucler2021', 'patel2023'] },
      { text: 'The sources disagree on which is commonest: infarction is called rare in some, yet it was the cause in 7 of 9 published cases in a review.', refIds: ['patel2023', 'beucler2021'] },
    ],
    spares: [
      { ids: ['bs_n_abducens'],
        claim: { text: 'Abducens nucleus: only the one eye fails to turn outwards. A lesion of the nucleus, or of the gaze centre beside it, stops both eyes from turning to that side; with facial palsy and opposite weakness this is Foville’s syndrome.', refIds: ['carvalho2020'] } },
      { ids: ['bs_n_facial'],
        claim: { text: 'Facial nucleus: it lies behind the lesion. The face is weak in the same way whether the nucleus or the fibres are hit.', refIds: ['carvalho2020'] } },
      { ids: ['bs_t_stt', 'bs_cn_vestibulocochlear_nerve', 'bs_n_cochlear_ant', 'bs_n_cochlear_post', 'bs_n_vestibular'],
        claim: { text: 'Spinothalamic tract and the nuclei of the eighth nerve, which lie further to the side: pain sense and hearing are kept.', refIds: ['ayele2021'] } },
      { ids: ['wm_ml'],
        claim: { text: 'Medial lemniscus, just behind the lesion. In some patients the infarct reaches it and feeling is reduced on the opposite side.', refIds: ['ceballos2019'] } },
    ],
    note: [
      { text: 'Definitions differ on the sixth nerve. It is included here, as in most of the definitions read here; one source calls it occasional, and a review lists the syndrome without it.', refIds: ['ceballos2019', 'ayele2021', 'beucler2021'] },
      { text: 'The sources also differ on the side of the ataxia. A review of pontine infarcts gives the opposite side, as here; another lists it on the side of the lesion, for the front of the pons and for the middle cerebellar peduncle at the side of the pons.', refIds: ['zedde2022', 'carvalho2020'] },
    ],
    drawing: { text: 'A wedge with its base on the front of the lower pons and its inner side along the midline, with a tongue running back and outwards to the facial nerve’s fibres; about 12 mm across, 22 mm from front to back and 12 mm high. A published infarct was also wedge-shaped and measured 25 × 10 mm (Ayele 2021), but it reached back into the tegmentum close to the midline. The drawn one stops in front of the medial lemniscus and bends round it, so that only the structures in the table are cut.', refIds: ['ayele2021'] },
    also: null,
  },
  {
    id: 'locked_in', name: 'Locked-in syndrome', level: 'pons', lesion: 'bs_lesion_locked_in', midline: true,
    line: { text: 'Paralysis of all four limbs, the face, the tongue and the throat with consciousness kept, so that only blinking and up-and-down eye movements are left. The lesion lies in the front of the pons on both sides.', refIds: ['leonard2019'] },
    what: [
      { text: 'This is the classic form. In the incomplete form some other voluntary movement is kept; in the total form the eye movements are lost as well.', refIds: ['leonard2019'] },
      { text: 'It is one lesion across the midline, and both sides of the body are affected.', refIds: ['leonard2019'] },
    ],
    rows: [
      { id: 'limbs', sign: 'Arms and legs paralysed', side: 'both', state: 'lost',
        ids: ['wm_cst'],
        label: 'Corticospinal tracts, in the base of the pons',
        refIds: ['leonard2019'] },
      { id: 'speech', sign: 'No speech; face, tongue and throat paralysed', side: 'both', state: 'lost',
        ids: ['wm_cbt'],
        label: 'Corticobulbar tracts, in the base of the pons',
        refIds: ['schnetzer2023', 'nouh2014'] },
      { id: 'gaze', sign: 'Eyes do not move from side to side', side: 'both', state: 'lost',
        ids: [],
        label: 'The gaze centre beside the abducens nucleus, or its fibres from the cortex (neither is drawn on this site)',
        often: 'kept in some incomplete forms',
        refIds: ['leonard2019', 'schnetzer2023'] },
      { id: 'vertical', sign: 'Eyes move up and down; lids open, blinking to command', side: 'both', state: 'kept',
        ids: ['bs_cn_oculomotor_nerve', 'bs_n_oculomotor', 'bs_n_trochlear'],
        label: 'Midbrain above the lesion: the vertical gaze centre (not drawn on this site), oculomotor and trochlear nuclei, oculomotor nerve (III)',
        refIds: ['leonard2019', 'schnetzer2023'] },
      { id: 'awake', sign: 'Awake and aware', side: 'both', state: 'kept',
        ids: ['bs_aan_dr', 'bs_aan_mnr', 'bs_aan_pag', 'bs_aan_vta', 'bs_aan_lc', 'bs_aan_ldtg', 'bs_aan_mrt', 'bs_aan_pbc', 'bs_aan_pno', 'bs_aan_ptg'],
        label: 'Arousal network nuclei behind and above the lesion, thalamus and cortex',
        often: 'a lesion that reaches back or up into them can impair consciousness',
        refIds: ['schnetzer2023'] },
      { id: 'feeling', sign: 'Feeling', side: 'both', state: 'varies',
        ids: ['wm_ml', 'bs_t_stt'],
        label: 'Medial lemniscus and spinothalamic tract, behind the lesion',
        often: 'anything from normal to absent',
        refIds: ['schnetzer2023', 'leonard2019'] },
    ],
    often: [
      { text: 'Of 139 published cases, 89 were classic, 46 incomplete and 3 total (one was not classified).', refIds: ['schnetzer2023'] },
      { text: 'Recovery is possible and can go on for years.', refIds: ['schnetzer2023'] },
    ],
    cause: [
      { text: 'Infarction or haemorrhage in the territory of the vertebral and basilar arteries, most importantly of the front of the pons. In 82 of the 139 published cases it was an infarct of the pons.', refIds: ['schnetzer2023'] },
      { text: 'Other causes include brain injury, central pontine myelinolysis, tumour and infection.', refIds: ['schnetzer2023'] },
      { text: 'Rarely the lesion lies in the midbrain, in both cerebral peduncles.', refIds: ['leonard2019', 'zedde2022'] },
    ],
    spares: [
      { ids: ['wm_ml', 'bs_t_stt'],
        claim: { text: 'Medial lemniscus and spinothalamic tract: feeling would be kept. In real patients the medial lemniscus is usually hit: in all seven of one MRI series. The same table lists the spinothalamic tract in five of the seven, although the paper calls it generally spared.', refIds: ['leonard2019'] } },
      { ids: ['bs_n_abducens', 'bs_cn_abducens_nerve'],
        claim: { text: 'Abducens nuclei and nerves: spared in the drawing, although the eyes do not move from side to side. The sources place that loss in the gaze centre beside the nucleus, in the nucleus itself or in the fibres that reach them from the cortex.', refIds: ['leonard2019', 'carvalho2020'] } },
    ],
    note: [
      { text: 'The first description is dated 1966 by one source and 1972 by another, both naming Plum and Posner.', refIds: ['leonard2019', 'schnetzer2023'] },
      { text: 'The classic form is drawn.', refIds: ['leonard2019'] },
    ],
    drawing: { text: 'One lesion across the midline in the base of the pons, on its front surface: about 25 mm across, 19 mm from front to back and 15 mm high. It stops just in front of the medial lemnisci.', refIds: [] },
    also: { ids: ['wm_mcp'],
      text: 'It also takes the fibres of the middle cerebellar peduncle that cross the base of the pons. No source read here ties a sign of this syndrome to them.',
      refIds: [] },
  },
];
export const SYNDROME = new Map(SYNDROMES.map((s) => [s.id as string, s]));
/** the view (groups.ts) a syndrome is, and the syndrome a view is */
export const syndromeView = (id: SyndromeId): string => `syn_${id}`;
export const syndromeOf = (view: string): BsSyndrome | undefined => (view.startsWith('syn_') ? SYNDROME.get(view.slice(4)) : undefined);

/** What a lesion takes of one structure, as the build measured it (bs-lesions.json). */
export interface LesionShare { status: 'taken' | 'part' | 'spared' }

/**
 * Where a card and its lesion disagree (none: they agree). Every structure of a sign that is lost is taken, or taken in
 * part and the row says so; every structure of a sign that is kept or varies, and everything named as spared, is spared;
 * and everything the shape takes, whole or in part, is in a row or in `also`, which holds nothing else.
 */
export function syndromeProblems(s: BsSyndrome, takes: Record<string, LesionShare>): string[] {
  const out: string[] = [];
  const of = (id: string) => takes[id]?.status ?? 'not measured';
  const inRows = new Set<string>();
  for (const r of s.rows) for (const id of r.ids) {
    if (r.state === 'lost') {
      inRows.add(id);
      if (of(id) !== 'taken' && !(of(id) === 'part' && r.label.includes('in part'))) out.push(`${s.id}, ${r.id}: ${id} is lost on the card, ${of(id)} by the shape`);
    } else if (of(id) !== 'spared') out.push(`${s.id}, ${r.id}: ${id} is ${r.state} on the card, ${of(id)} by the shape`);
  }
  for (const x of s.spares) for (const id of x.ids) if (of(id) !== 'spared') out.push(`${s.id}: ${id} is spared on the card, ${of(id)} by the shape`);
  const cut = Object.keys(takes).filter((id) => takes[id].status !== 'spared' && !inRows.has(id)).sort();
  const also = [...(s.also?.ids ?? [])].sort();
  if (cut.join() !== also.join()) out.push(`${s.id}: the shape also cuts ${cut.join(', ') || 'nothing'}; the card says ${also.join(', ') || 'nothing'}`);
  return out;
}
