import { WM_DRAWN } from './drawn';
import type { Claim, TractGroup, TractTopicInput } from './schema';

/**
 * White-matter section content (October 2026). Every sentence paraphrases the cited abstract
 * (PubMed), except claims citing the papers read in their open-access full texts, which the
 * References page lists (src/ui/tracts-pages.ts): yeh2018 / yeh2022 (PMC6921501, PMC9395399)
 * among them, and since the site audit's B-019 and B-020 jiang2020 (PMC7559600), morecraft2018
 * (PMC6107685), keser2015 (PMC4389543), hau2016 (PMC4877506) and zhang2020 (PMC7028272).
 * Nothing is added from memory; where the sources say nothing (for example the course of
 * SLF I in detail) the card says less.
 *
 * Where each tract's streamlines end on the cortex is not written here: it is measured by
 * pipeline/wm_ends.py (src/data/generated/wm-ends.json, read through src/data/ends.ts).
 *
 * What the cards say of the atlas bundles' own shape (`measured`) is measured by pipeline/wm_measure.py
 * (src/data/generated/wm-measured.json). The figures are written out here, because the browser tests
 * import this file and cannot load JSON through it; tests/unit/tracts.test.ts holds every one of them,
 * and the regions the sentences name, to that file. After a rebuild that moves them, that test says which.
 */

const c = (text: string, ...refIds: string[]): Claim => ({ text, refIds });

export const TOPICS: TractTopicInput[] = [
  {
    id: 'wm_af', name: 'Arcuate fasciculus', abbr: 'AF', aliases: ['arcuate fascicle'], type: 'association', tier: 'core',
    summary: 'Dorsal perisylvian language tract arching around the end of the Sylvian fissure; the classic subcortical site of phonemic paraphasia during awake mapping.',
    course: [
      c('Arises from the caudal superior temporal gyrus, arches around the caudal end of the Sylvian fissure and runs to the lateral prefrontal cortex together with SLF II fibres; it is counted as the fourth subdivision of the SLF.', 'makris2005'),
      c('Besides the direct pathway between Broca’s and Wernicke’s territories, tractography shows an indirect pathway lateral to it through inferior parietal cortex: an anterior segment (Broca–inferior parietal) and a posterior segment (inferior parietal–Wernicke).', 'catani2005'),
      c('Strongly left-lateralized: in a 30-subject template the left AF had twice the volume of the right, and the left superior temporal gyrus contributed five times more fibre volume.', 'fernandezmiranda2015'),
    ],
    connections: [
      c('Frontal terminations: pars opercularis, pars triangularis, ventral precentral gyrus and caudal middle frontal gyrus.', 'fernandezmiranda2015'),
      c('In the left AF an inner (ventral) pathway links pars opercularis with the superior and rostral middle temporal gyri, and an outer (dorsal) pathway links ventral precentral and caudal middle frontal gyri with the caudal middle and inferior temporal gyri. The right AF shows no such segmentation.', 'fernandezmiranda2015'),
    ],
    functions: [
      c('Phonology: subcortical stimulation of the AF elicits phonemic paraphasia.', 'duffau2008', 'mandonnet2007', 'maldonado2011a'),
      c('In a comparison with tractography, AF stimulation mostly caused articulatory and phonemic or syntactic errors, and less often semantic paraphasias.', 'leclercq2010'),
      c('Whether the AF is specialised for language is debated: some argue it is a domain-general pathway.', 'dick2012'),
      c('After resection of low-grade glioma, mentalizing deficits related mainly to right fronto-parietal disconnection; accuracy in low-level (perception-based) mentalizing correlated with AF disconnection.', 'herbet2014'),
    ],
    deficits: [
      c('Lesion of the classical arcuate pathway was held to cause conduction aphasia; the varied presentations of conduction aphasia fit the two parallel (direct and indirect) pathways better.', 'catani2005'),
    ],
    surgery: [
      c('In 115 awake patients with grade II glioma of the left hemisphere, one or more of five subcortical language pathways, the AF (phonemic paraphasia) among them, were found in every patient and kept as resection limits; 98% returned to baseline or better.', 'duffau2008'),
      c('In left inferior parietal gliomas, phonemic paraphasia came from the posterosuperior AF, deeper and more superior than the SLF III fibres that gave articulatory errors.', 'maldonado2011a'),
    ],
    atlas: [
      c('The right AF could not be tracked in 19 of the 1065 atlas subjects; in some it was labelled SLF III because it did not reach the superior temporal lobe.', 'yeh2022'),
    ],
  },
  {
    id: 'wm_slf1', name: 'Superior longitudinal fasciculus I', abbr: 'SLF I', aliases: [], type: 'association', tier: 'core',
    summary: 'The most dorsal SLF branch, in the superior parietal and superior frontal white matter next to the cingulum.',
    course: [
      c('Lies in the white matter of the superior parietal and superior frontal lobes and extends to the dorsal premotor and dorsolateral prefrontal regions.', 'makris2005'),
      c('Lies close to the cingulum and is separated from SLF II and III by the frontal aslant tract.', 'yeh2022'),
    ],
    connections: [
      c('Diffusion imaging defines only the stem of each SLF branch; its origins and terminations were extrapolated from tract-tracing in non-human primates.', 'makris2005'),
      c('By its cortical connections it groups with the cingulum pathways rather than with SLF II and III.', 'yeh2022'),
      c('Whether it is a tract of its own is disputed: in a tractography and dissection study the fibres corresponding to SLF I proved part of the cingulum system in all cases, while a focused dissection study separated it from the cingulum by a clear cleavage plane. (“Dorsal SLF” names SLF II in the first study and SLF I in the second.)', 'wang2016', 'komaitis2020'),
    ],
    functions: [
      c('Not counted among the language-eloquent tracts: studies cited in the atlas paper found no significant language function for SLF I.', 'yeh2022'),
    ],
    deficits: [],
    surgery: [],
    atlas: [],
  },
  {
    id: 'wm_slf2', name: 'Superior longitudinal fasciculus II', abbr: 'SLF II', aliases: [], type: 'association', tier: 'core',
    summary: 'Central SLF branch from the angular gyrus to caudal-lateral prefrontal cortex; its damage best predicts left spatial neglect after right-hemisphere stroke.',
    course: [
      c('Occupies the central core of the white matter above the insula, from the angular gyrus to the caudal-lateral prefrontal regions.', 'makris2005'),
    ],
    connections: [
      c('Clusters with the AF, SLF III and frontal aslant tract in an “arcuate system” whose members all connect to Broca’s area.', 'yeh2022'),
    ],
    functions: [
      c('Visuospatial attention: damage to SLF II best predicts left spatial neglect (see below).', 'thiebaut2014'),
      c('Right-hemisphere dominance for visuospatial attention goes with a larger parieto-frontal network on the right, and the degree of anatomical lateralization correlated with the asymmetry of visuospatial performance.', 'thiebaut2011'),
      c('Language: the areas linked to post-surgical deficits include regions reached by the AF, SLF II and SLF III.', 'yeh2022'),
    ],
    deficits: [
      c('In 58 patients with right middle cerebral artery stroke, damage to SLF II was the best predictor of left spatial neglect among the parietal–frontal pathways.', 'thiebaut2014'),
    ],
    surgery: [
      c('During awake surgery, stimulation of the right inferior parietal lobule or caudal superior temporal gyrus shifted line bisection to the right; the strongest shifts came from subcortical stimulation of a parietal–frontal pathway (named the superior occipitofrontal fasciculus in that study, which does not say which branch of the SLF it is).', 'thiebaut2005'),
    ],
    atlas: [],
  },
  {
    id: 'wm_slf3', name: 'Superior longitudinal fasciculus III', abbr: 'SLF III', aliases: ['ventral SLF', 'lateral SLF'], type: 'association', tier: 'core',
    summary: 'Opercular SLF branch from the supramarginal gyrus to ventral premotor cortex; stimulating it disturbs articulation.',
    course: [
      c('Lies in the white matter of the parietal and frontal opercula, from the supramarginal gyrus to the ventral premotor and prefrontal regions.', 'makris2005'),
    ],
    connections: [
      c('Horizontal SLF fibres connect the supramarginal gyrus with the ventral premotor cortex.', 'maldonado2011b'),
    ],
    functions: [
      c('Articulation: stimulating the horizontal SLF fibres between the supramarginal gyrus and ventral premotor cortex causes dysarthria.', 'maldonado2011b'),
      c('No semantic disturbance was elicited from any part of the left SLF, during stimulation or after surgery.', 'maldonado2011b'),
    ],
    deficits: [
      c('Stimulation of the left ventral premotor cortex and of the lateral SLF beneath it caused anarthria in all eight patients studied.', 'vangeemen2014'),
    ],
    surgery: [
      c('In left inferior parietal gliomas, articulatory disturbances came from white matter in the anterior and lateral cavity, corresponding to the horizontal part of SLF III; it was a reproducible subcortical landmark.', 'maldonado2011a'),
      c('The left ventral premotor cortex showed limited plasticity, probably because it must stay connected to the lateral SLF; its partial resection was possible only after some redistribution.', 'vangeemen2014'),
    ],
    atlas: [],
  },
  {
    id: 'wm_ifof', name: 'Inferior fronto-occipital fasciculus', abbr: 'IFOF', aliases: ['inferior occipitofrontal fasciculus'], type: 'association', tier: 'core',
    summary: 'Long ventral tract from the frontal lobe to occipital and posterior temporal cortex through the floor of the external capsule; the subcortical site of semantic paraphasia.',
    course: [
      c('Passes from the temporal lobe through the temporal stem into the extreme and external capsules, together with the uncinate fasciculus.', 'kier2004'),
      c('Its subcomponents pass through the anterior floor of the external capsule and then fan out to their posterior terminations.', 'wu2016'),
      // (the site audit's B-024)
      c('Whether it is peculiar to man is disputed: a tractography study with a review of two centuries of post-mortem and imaging work found that no equivalent of the human IFOF had been demonstrated in the monkey, and left open whether it is a uniquely human pathway; tractography and Klingler dissection in vervet monkeys then found fronto-occipital fibres that closely resemble it in course, organization and terminations, distinct from the neighbouring bundles.', 'forkel2014', 'sarubbo2019'),
    ],
    connections: [
      c('Two posterior components: a superficial, dorsal one to the superior parietal lobe and posterior superior and middle occipital gyri, and a deep, ventral one to the posterior inferior occipital gyrus and temporo-basal area.', 'martino2010'),
      c('In the frontal lobe a superficial layer ends in the inferior frontal gyrus; a deeper layer ends in the middle frontal gyrus and dorsolateral prefrontal cortex (posterior part), the middle frontal gyrus and lateral orbitofrontal cortex (middle part), and the orbitofrontal cortex and frontal pole (anterior part).', 'sarubbo2013'),
    ],
    functions: [
      c('Semantics: subcortical stimulation of the IFOF elicits semantic paraphasia.', 'duffau2005', 'duffau2008', 'mandonnet2007', 'leclercq2010'),
      c('Its parts may serve different functions: semantic processing (superficial layer and posterior deep component), multimodal sensory-motor integration (middle component), and emotional and behavioural aspects (anterior component). These were offered as hypotheses.', 'sarubbo2013'),
    ],
    deficits: [],
    surgery: [
      c('Where semantic paraphasias were elicited subcortically: under the depth of the posterior superior temporal sulcus in temporal gliomas, at the anterior floor of the external capsule in insular gliomas, and under the inferior frontal sulcus in frontal tumours. These sites were preserved and no permanent deficit followed.', 'duffau2005'),
      c('In a lateral frontal approach the IFOF and SLF form the posterolateral functional boundary of the resection.', 'debenedictis2012'),
    ],
    atlas: [
      c('Inter-individual variability is high (at most 40% overlap in its central part), with no left–right asymmetry.', 'wu2016'),
    ],
  },
  {
    id: 'wm_ilf', name: 'Inferior longitudinal fasciculus', abbr: 'ILF', aliases: [], type: 'association', tier: 'core',
    summary: 'Occipito-temporal tract for visual cognition; in the left temporal lobe it can be resected in part without lasting language loss.',
    course: [
      c('A long-range, multilayered and bidirectional association tract from occipital and temporo-occipital areas to the anterior temporal lobe.', 'herbet2018'),
    ],
    connections: [
      c('Joins posterior occipito-temporal regions to the temporal pole; with the uncinate fasciculus relaying from the temporal pole to frontobasal areas it may form an indirect ventral language route.', 'mandonnet2007'),
    ],
    functions: [
      c('Processes and modulates visual cues and so supports visually guided decisions and behaviour.', 'herbet2018'),
    ],
    deficits: [
      c('Sudden disruption mainly impairs visual cognition: visual agnosia, prosopagnosia and alexia. Bilateral disruption is highly detrimental.', 'herbet2018'),
    ],
    surgery: [
      c('In 12 awake left temporal glioma resections, stimulation of the ILF never disturbed language, and all patients recovered despite resection of at least part of it: it appears not indispensable for language.', 'mandonnet2007'),
      c('Disruption of its anterior part can be compensated by the contralateral tract.', 'herbet2018'),
    ],
    atlas: [],
  },
  {
    id: 'wm_uf', name: 'Uncinate fasciculus', abbr: 'UF', aliases: [], type: 'association', tier: 'core',
    summary: 'Hook-shaped tract between the anterior temporal lobe and orbitofrontal cortex through the temporal stem; its resection impairs proper-name retrieval.',
    course: [
      c('Runs from the temporal lobe through the temporal stem into the extreme and external capsules; Meyer’s loop of the optic radiation lies next to it at the level of the amygdala.', 'kier2004'),
      // (the site audit's B-020: the summary's “hook-shaped”)
      c('Reil described it in 1809 as the hook-shaped fibres behind the insula; it connects fronto-orbital cortex with the temporal pole.', 'hau2016'),
    ],
    connections: [
      c('A bidirectional, long-range tract between the lateral orbitofrontal cortex and Brodmann area 10, and the anterior temporal lobes.', 'vonderheide2013'),
    ],
    functions: [
      c('Proposed roles in episodic memory, language and social-emotional processing; the review’s hypothesis is that it lets temporal-lobe memory associations (such as a person’s name, face and voice) guide behaviour through the orbitofrontal cortex.', 'vonderheide2013'),
    ],
    deficits: [
      c('Abnormalities of the tract have been linked to several psychiatric disorders.', 'vonderheide2013'),
    ],
    surgery: [
      c('Of 44 patients operated on awake for a left frontal or temporal glioma, 18 had the uncinate fasciculus removed; three months later they named famous faces and objects worse than those without removal, and removing its frontal or its temporal part had lasting consequences for naming famous faces. Conceptual knowledge was intact.', 'papagno2011'),
    ],
    atlas: [],
  },
  {
    id: 'wm_fat', name: 'Frontal aslant tract', abbr: 'FAT', aliases: ['aslant tract'], type: 'association', tier: 'core', parcels: ['sma', 'presma'],
    summary: 'Short frontal tract from the inferior frontal gyrus up to SMA and pre-SMA; on the left it supports speech initiation.',
    course: [
      c('An intralobar frontal tract identified by spherical deconvolution tractography and confirmed by post-mortem dissection.', 'catani2012'),
    ],
    connections: [
      c('Connects the posterior Broca region (inferior frontal gyrus) with the supplementary motor area (SMA) and pre-SMA.', 'catani2012', 'dick2019'),
    ],
    functions: [
      c('Left FAT: speech initiation, stuttering and verbal fluency. Right FAT: executive function, namely inhibitory control and conflict monitoring for action.', 'dick2019'),
      c('Proposed overall role: planning, timing and coordination of sequential movements, specialised for speech on the left and for general action control on the right.', 'dick2019'),
    ],
    deficits: [
      c('Resection close to the left FAT was associated with transient speech-initiation disorders, and the cavity-to-FAT distance correlated with semantic and phonemic verbal fluency.', 'kinoshita2015'),
    ],
    surgery: [
      c('In 19 awake frontal glioma resections, subcortical stimulation of the FAT or fronto-striatal tract inhibited movement and/or speech in all patients but one.', 'kinoshita2015'),
      c('Its medial end is the SMA and pre-SMA. SMA resection gives a regressive SMA syndrome whose deficits follow SMA somatotopy: leg, arm, face and, in the left SMA, language, from posterior to anterior.', 'catani2012', 'fontaine2002'),
    ],
    atlas: [
      c('Left-lateralized in 12 healthy right-handed subjects.', 'catani2012'),
    ],
  },
  {
    id: 'wm_cing_fp', name: 'Cingulum, frontal–parietal (dorsal) segment', abbr: 'Cingulum (dorsal)', aliases: ['cingulum bundle'], type: 'association', tier: 'core',
    summary: 'Medial association bundle in the cingulate white matter linking frontal and parietal cortex; lesions usually cause only mild deficits.',
    course: [
      c('Its composition changes along its length as fibres join and leave, despite its apparent continuity.', 'bubb2018'),
    ],
    connections: [
      c('Interconnects frontal, parietal and medial temporal sites and links subcortical nuclei to the cingulate gyrus.', 'bubb2018'),
    ],
    functions: [
      c('Imaging links the dorsal cingulum to executive control, emotion and pain.', 'bubb2018'),
      c('After glioma resection, accuracy in high-level (inference-based) mentalizing correlated with cingulum disconnection.', 'herbet2014'),
    ],
    deficits: [
      c('Despite extensive disconnection, cingulum lesions typically produce only mild deficits, pointing to parallel pathways.', 'bubb2018'),
      c('Cingulum abnormalities are reported in schizophrenia, depression, PTSD, OCD, autism spectrum disorder, mild cognitive impairment and Alzheimer’s disease.', 'bubb2018'),
    ],
    surgery: [],
    atlas: [
      c('The atlas divides the cingulum into several segments; this section shows the frontal–parietal and parahippocampal ones.', 'yeh2022'),
    ],
  },
  {
    id: 'wm_cing_ph', name: 'Cingulum, parahippocampal segment', abbr: 'Cingulum (parahippocampal)', aliases: ['parahippocampal cingulum'], type: 'association', tier: 'core',
    summary: 'Ventral, temporal part of the cingulum bundle, implicated in episodic memory.',
    course: [
      c('The cingulum bundle reaches the medial temporal lobe; this segment is its parahippocampal part.', 'bubb2018'),
    ],
    connections: [
      c('Interconnects frontal, parietal and medial temporal sites.', 'bubb2018'),
    ],
    functions: [
      c('Imaging links the parahippocampal cingulum to episodic memory.', 'bubb2018'),
    ],
    deficits: [
      c('Cingulum abnormalities are reported in mild cognitive impairment and Alzheimer’s disease, among other conditions.', 'bubb2018'),
    ],
    surgery: [],
    atlas: [],
  },
  {
    id: 'wm_or', name: 'Optic radiation', abbr: 'OR', aliases: ['geniculocalcarine tract', 'Meyer’s loop'], type: 'projection', tier: 'core',
    summary: 'Visual projection from the lateral geniculate nucleus to the calcarine cortex; its anterior Meyer’s loop is at risk in temporal lobe surgery.',
    course: [
      c('Runs from the lateral geniculate nucleus to the calcarine sulcus in three bundles, named by their direction on leaving the nucleus: Meyer’s loop, central and direct.', 'sherbondy2008'),
      c('Meyer’s loop reaches forward to the level of the amygdala in the temporal stem, beside the uncinate fasciculus and anterior commissure.', 'kier2004'),
      c('Dissections of 25 hemispheres measured its three-dimensional course and its relations to the temporal horn, trigone and occipital horn of the lateral ventricle for temporal lobe surgery.', 'ebeling1988'),
    ],
    connections: [
      c('Lateral geniculate nucleus to calcarine (primary visual) cortex.', 'sherbondy2008'),
    ],
    functions: [
      c('Carries the visual pathway from thalamus to cortex.', 'sherbondy2008'),
    ],
    deficits: [
      c('Damage to Meyer’s loop during anterior temporal lobe resection causes superior quadrantic visual field defects, sometimes severe enough to prohibit driving.', 'yogarajah2009'),
    ],
    surgery: [
      c('The tip of Meyer’s loop lay 24–47 mm (mean 35) behind the temporal pole in controls, and −11 to +9 mm (mean 0) from the tip of the temporal horn. Distance to the temporal pole and resection size predicted the field defect.', 'yogarajah2009'),
      c('Tractography placed the tip of Meyer’s loop 28 ± 3 mm behind the temporal pole, with a 1 cm range across people, so it should be located in each patient.', 'sherbondy2008'),
      c('Direct subcortical stimulation in awake patients identifies the optic radiation by transient visual disturbance: of 14 glioma patients, only one had a permanent hemianopia although quadrantanopia was expected in 12.', 'grascombe2012'),
    ],
    atlas: [],
    measured: ['The atlas bundle shows a shallow Meyer’s loop: 41% of streamlines on the left and 12% on the right run more than 5 mm forward of their thalamic end, 29–31 mm from the midline, before turning back; the most anterior lie 44–46 mm behind this template’s temporal pole, at the posterior end of the published range. It starts in the posterior thalamus, about 9 mm from the midline, not at the lateral geniculate body.'],
  },
  {
    id: 'wm_cst', name: 'Corticospinal tract', abbr: 'CST', aliases: ['pyramidal tract'], type: 'projection', tier: 'core', parcels: ['m1'],
    drawn: WM_DRAWN.wm_cst,
    summary: 'The principal pathway for voluntary movement, fanning from the motor cortex through the internal capsule to the spinal cord.',
    course: [
      c('Fans out from the precentral (motor) cortex along the cortical surface; its lateral fanning parts cross with the horizontally passing fibres of the corpus callosum (a crossing configuration, not a passage through it) and are missed by traditional low-angular-resolution tractography.', 'yeh2018'),
      c('In the posterior limb of the internal capsule it lies in a compact area in the third quarter (of four, front to back), more posterior than classically taught; in 17 of 20 tracts hand fibres lay anterolateral to foot fibres.', 'holodny2005'),
      c('Most axons cross the midline at the junction of brainstem and spinal cord, in the pyramidal decussation.', 'welniarz2017'),
    ],
    connections: [
      c('Cortex to spinal cord: the main route of cortical control over spinal motor activity.', 'welniarz2017'),
    ],
    functions: [
      c('The principal motor pathway for voluntary movement; its malformations show its role in the lateralization of motor control.', 'welniarz2017'),
    ],
    deficits: [],
    surgery: [
      c('Subcortical motor evoked potential mapping estimates the distance from the resection cavity to the CST; the relation of stimulation intensity to distance is non-linear and cathodal stimulation suited best. In 37 patients there was no new permanent motor deficit.', 'shiban2015'),
      c('Rostral to the CST, white matter under the dorsal premotor cortex and SMA gives negative motor responses with a somatotopy: leg mesial and posterior, then arm, then face and speech lateral and anterior.', 'rech2016'),
      c('The pyramidal tract with premotor fibres forms the posterior and posteromedial boundary of a lateral frontal resection.', 'debenedictis2012'),
    ],
    atlas: [
      c('Projection pathways such as the CST vary less between individuals than the arcuate fasciculus and SLF.', 'yeh2022'),
    ],
  },
  {
    id: 'wm_cbt', name: 'Corticobulbar tract', abbr: 'CBT', aliases: [], type: 'projection', tier: 'core', parcels: ['m1'],
    drawn: WM_DRAWN.wm_cbt,
    summary: 'Motor projection fanning from the precentral cortex alongside the CST; relevant to facial motor function and swallowing.',
    course: [
      c('Like the CST, fans out from the precentral (motor) cortex along the cortical surface.', 'yeh2018'),
      c('The lateral fanning parts of the corticospinal and corticobulbar tracts cross with the horizontally passing fibres of the corpus callosum and, at that crossing, cannot be resolved reliably by traditional low-angular-resolution tractography.', 'yeh2018'),
    ],
    connections: [
      c('A projection pathway: projection pathways connect cortical areas with subcortical nuclei and the brainstem.', 'yeh2018'),
    ],
    functions: [
      c('Swallowing: involvement of the tract on both sides was associated with dysphagia after a unilateral corona radiata infarction.', 'ko2019'),
      c('Facial motor control: transcranial stimulation of the corticobulbar tract evokes facial muscle responses (facial corticobulbar MEPs) used to monitor facial nerve function.', 'fernandezconejero2022'),
    ],
    deficits: [
      c('After unilateral corona radiata infarction involving the CBT, leukoaraiosis involving the other side’s CBT independently predicted the feeding method at discharge.', 'ko2019'),
    ],
    surgery: [
      c('In 100 skull base operations, loss of facial corticobulbar MEPs went with complete facial paralysis that did not recover; an amplitude fall above 65% separated outcomes with 89% sensitivity and 99% specificity.', 'fernandezconejero2022'),
    ],
    atlas: [
      c('The tract could not be reconstructed in every atlas subject (left 983 and right 1054 of 1065), probably because tracking struggles with its sharp turns.', 'yeh2022'),
    ],
  },
  {
    id: 'wm_cc', name: 'Corpus callosum', abbr: 'CC', aliases: [], type: 'commissural', tier: 'core',
    summary: 'The great commissure between the hemispheres, arranged front to back by the cortex it connects.',
    course: [
      c('Tractography divides its midsagittal section into five vertical segments, front to back: fibres to prefrontal, premotor and supplementary motor, primary motor, and primary sensory cortex, then parietal, temporal and occipital cortex.', 'hofer2006'),
      c('Callosal motor fibres cross further back than the classic Witelson scheme indicates.', 'hofer2006'),
    ],
    connections: [
      c('Each midsagittal segment carries the fibres of its own cortical territory, in the order given above.', 'hofer2006'),
      c('A commissural pathway: commissural pathways (corpus callosum, anterior and posterior commissure) connect the two hemispheres.', 'yeh2018'),
    ],
    functions: [
      c('Split-brain studies showed the regional specificity of the callosum and its role in integrating the hemispheres, including the perception of causality and an integrated sense of self.', 'gazzaniga2005'),
    ],
    deficits: [],
    surgery: [
      c('Corpus callosotomy for drug-resistant epilepsy (1644 patients, 49 series): complete seizure freedom 12%, complete freedom from drop attacks 62%. Total callosotomy freed more patients from drop attacks than anterior callosotomy (72% vs 57%).', 'wu2023'),
    ],
    atlas: [],
    measured: [
      'Some of its streamlines run 2 mm or more inside this template’s ventricles: the bundle is an average of young adults laid on a template whose ventricles are wider (measured in the site’s audit, November 2026).',
    ],
  },
  {
    id: 'wm_fx', name: 'Fornix', abbr: 'Fornix', aliases: [], type: 'projection', tier: 'core',
    summary: 'Limbic tract on the mesial side of the hemisphere, part of the Papez circuit; bilateral injury, as after third-ventricle colloid cyst surgery, causes anterograde amnesia.',
    course: [
      c('A white matter bundle in the mesial aspect of each hemisphere that connects nodes of a limbic circuit.', 'senova2020'),
      c('As a midline structure it is exposed to the shearing forces of diffuse axonal injury.', 'thomas2011'),
    ],
    connections: [
      c('Part of the Papez circuit.', 'thomas2011'),
      c('Preclinical work divides it into two functional axes: a septohippocampal pathway and a subiculothalamic pathway.', 'senova2020'),
      c('Mammillary body volume falls after fornix damage, so it serves as an indirect marker of fornix integrity.', 'tsivilis2008'),
    ],
    functions: [
      c('Believed to play a key role in cognition and episodic memory recall.', 'senova2020'),
      c('In 38 people after colloid cyst removal, mammillary body volume correlated with 13 of 14 tests of episodic recall but poorly with recognition memory.', 'tsivilis2008'),
    ],
    deficits: [
      c('Damage causes anterograde amnesia. Midline gliomas and lymphoma can infiltrate it; herpes simplex encephalitis, multiple sclerosis and Wernicke encephalopathy can involve it; infarction is rare but can cause an acute amnesic syndrome.', 'thomas2011'),
      c('Forniceal atrophy can help in the assessment of mesial temporal sclerosis.', 'thomas2011'),
    ],
    surgery: [
      c('In 12 patients after removal of a third-ventricle colloid cyst, bilateral interruption of the fornix, seen in 3, was the only consistent MRI predictor of poor memory; those 3 were poor at learning and recall, and less impaired in recognition.', 'aggleton2000'),
      c('Fornix/hypothalamus DBS was tested in a phase I trial in six patients with mild Alzheimer’s disease: it drove activity in the memory circuit and reversed impaired temporal and parietal glucose metabolism on PET, with no serious adverse events.', 'laxton2010'),
      c('Optimal targets and stimulation parameters for forniceal DBS for memory have yet to be determined.', 'senova2020'),
    ],
    atlas: [],
    measured: [
      'The atlas’s fornix stops short of the mammillary body as the DBS section draws it: its front ends lie several millimetres from it, further on the right than on the left (measured in the site’s audit, November 2026).',
      'Near the hypothalamus this atlas’s fornix lies a median 3.1 mm (left) and 3.9 mm (right) from the fornix label of the Neudorfer 2020 hypothalamus atlas shown in the DBS section; the whole-millimetre shift that brings them closest (up to 2 mm tried on each axis) is 1 mm to the right, 2 mm anterior and 2 mm superior on the left, and 2 mm to the left, 2 mm anterior and 2 mm superior on the right. No other tract showed such an offset. The T1 sampled along it is darker than along the other tracts (cerebrospinal fluid next to a thin tract). For millimetre questions near the fornix columns, use the DBS section’s fornix.',
    ],
  },
  // ---------------------------------------------------------------- extended tier
  {
    id: 'wm_mdlf', name: 'Middle longitudinal fasciculus', abbr: 'MdLF', aliases: ['middle longitudinal fascicle'], type: 'association', tier: 'extended',
    summary: 'Long association tract from the superior temporal gyrus and temporal pole to the parietal lobe; resected in part without permanent language loss.',
    course: [
      c('Runs principally between the superior temporal gyrus and the parietal lobe. Its two connections travel together through the dorsal temporal pole and superior temporal gyrus, then split towards the parietal lobe: one ventrolateral to the angular gyrus, one dorsomedial to the superior parietal lobule.', 'makris2013'),
      c('The extreme capsule fibres lie medial and rostral to it, partly flanking the medial wall of the insula.', 'makris2009'),
    ],
    connections: [
      c('In combined tractography and fibre microdissection, the human MdLF connects the superior temporal gyrus with the superior parietal lobule and parieto-occipital region, with only minor connections to the angular gyrus, unlike the monkey tract.', 'wang2013'),
    ],
    functions: [
      c('Suggested roles: language and attention for the superior temporal–angular connection; visuospatial and audiovisual integration for the superior temporal–superior parietal connection.', 'makris2013'),
      c('An alternative proposal: rather than a language tract, the MdLF may belong to the dorsal “where” pathway of the auditory system.', 'wang2013'),
    ],
    deficits: [
      c('Proposed clinical relevance in primary progressive aphasia, frontotemporal dementia, posterior cortical atrophy, Alzheimer’s disease, ADHD and schizophrenia.', 'makris2013'),
    ],
    surgery: [
      c('In eight left superior temporal glioma resections that removed a large part of the MdLF, its stimulation never disturbed picture naming and no new permanent language deficit followed; the IFOF (semantic paraphasia) formed the functional boundary. The MdLF may participate in, but is not essential for, language.', 'dewitthamer2011'),
    ],
    atlas: [],
  },
  {
    id: 'wm_tpat', name: 'Temporo-parietal aslant tract', abbr: 'TPAT', aliases: ['vertical arcuate fasciculus', 'posterior arcuate fasciculus', 'posterior SLF'], type: 'association', tier: 'extended',
    summary: 'Vertical tract between ventral parietal and temporal cortex, earlier described as the vertical (posterior) segment of the arcuate fasciculus.',
    course: [
      c('A bipartite system with dorsal and ventral subdivisions, running vertically between the ventral parietal and temporal regions; spatially separate from the vertical occipital fasciculus.', 'panesar2019'),
    ],
    connections: [
      c('Connects ventral parietal with temporal regions, with variable connections and no volumetric lateralization.', 'panesar2019'),
    ],
    functions: [
      c('Because it shows no overall connective or volumetric lateralization, it was proposed to be distinct from the arcuate system and renamed.', 'panesar2019'),
      c('In the atlas’s tract-to-region clustering it groups with the MdLF, VOF and ILF in a posterior ventral system.', 'yeh2022'),
    ],
    deficits: [],
    surgery: [],
    atlas: [],
  },
  {
    id: 'wm_vof', name: 'Vertical occipital fasciculus', abbr: 'VOF', aliases: [], type: 'association', tier: 'extended',
    summary: 'The only major bundle linking dorsolateral and ventrolateral visual cortex; rediscovered a century after its first description.',
    course: [
      c('A short, vertical fascicle of the posterior hemisphere.', 'panesar2019'),
      c('Found in every one of 74 hemispheres with a dedicated tractography algorithm; its tissue properties (such as myelination) differ from neighbouring tracts.', 'yeatman2014'),
      c('A non-lateralized, non-segmented system connecting lateral occipital areas with basal temporal regions.', 'panesar2019'),
    ],
    connections: [
      c('The only major fibre bundle connecting dorsolateral and ventrolateral visual cortex; its terminations sit in consistent positions relative to the cortical folding of the dorsal and ventral visual streams.', 'yeatman2014'),
    ],
    functions: [
      c('Likely carries signals between ventral regions for the perception of visual categories (words, faces, bodies) and dorsal regions for eye movements, attention and motion perception.', 'yeatman2014'),
    ],
    deficits: [],
    surgery: [],
    atlas: [],
  },
  {
    id: 'wm_emc', name: 'Extreme capsule fasciculus', abbr: 'EmC', aliases: ['extreme capsule'], type: 'association', tier: 'extended',
    summary: 'Ventral fronto-temporal fibre system linking pars triangularis with the superior temporal gyrus, medial to the MdLF along the insula.',
    course: [
      c('A long association pathway from the inferior frontal region to the superior temporal gyrus, extending into the inferior parietal lobule; medial and rostral to the MdLF, partly flanking the medial wall of the insula.', 'makris2009'),
      c('Distinguishable from the external capsule, uncinate fascicle, arcuate fascicle, SLF II and III and the ILF.', 'makris2009'),
    ],
    connections: [
      c('Pars triangularis (area 45) connects with the superior temporal gyrus, anterior to Heschl’s gyrus, through the extreme capsule fibre system; pars opercularis (area 44) instead connects with the rostral inferior parietal lobule through SLF III.', 'frey2008'),
    ],
    functions: [
      c('Its course through Broca’s and Wernicke’s territories suggests a role in language.', 'makris2009'),
      c('Among the pathways proposed to support language; its role is still debated.', 'dick2012'),
    ],
    deficits: [],
    surgery: [],
    atlas: [],
    measured: ['The atlas bundle links the insula (front ends) with the postcentral gyrus and superior parietal lobule (left) or the superior parietal lobule (right); it does not reach pars triangularis or the superior temporal gyrus.'],
  },
  {
    id: 'wm_ac', name: 'Anterior commissure', abbr: 'AC', aliases: [], type: 'commissural', tier: 'extended',
    summary: 'Small commissure in front of the fornix columns whose temporal limbs reach the temporal stem.',
    course: [
      c('In dissection its fibres curve laterally within the basal forebrain; the anterior (olfactory) limb was sometimes absent, and the tip of the temporal limb intermingled with other fasciculi in a dense network.', 'peltier2011'),
      c('In the temporal stem, Meyer’s loop of the optic radiation lies next to the uncinate fasciculus and anterior commissure.', 'kier2004'),
    ],
    connections: [
      c('A commissural pathway between the hemispheres; its olfactory and occipital connections had to be tracked separately to complete it in the atlas.', 'yeh2018'),
    ],
    functions: [],
    deficits: [
      c('Can be involved in diffuse axonal injury, schizophrenia and tumour dissemination.', 'peltier2011'),
    ],
    surgery: [],
    atlas: [],
    measured: ['Each half of the atlas bundle runs on to the occipital lobe: its far ends lie at the occipital pole, in the lingual gyrus and in the calcarine sulcus (left) and at the occipital pole (right, 74%; temporal pole 11%), about 270 mm from end to end.'],
  },
  {
    id: 'wm_atr', name: 'Anterior thalamic radiation', abbr: 'ATR', aliases: ['anterior corticothalamic tract'], type: 'projection', tier: 'extended',
    summary: 'Thalamo-frontal projection through the anterior limb of the internal capsule; among the fibres that several historical lesion operations for depression had in common.',
    course: [
      c('Converges with the superolateral branch of the medial forebrain bundle in the anterior limb of the internal capsule and in medial prefrontal cortex.', 'coenen2012'),
      c('Visualized directly with 7 T track-density imaging.', 'cho2015'),
    ],
    connections: [
      c('Thalamus to frontal cortex: diffusion tractography segments the thalamus by cortical connectivity into subregions matching histological nuclei.', 'behrens2003'),
    ],
    functions: [
      c('Proposed, with the medial forebrain bundle, to balance negative and positive affect (punishment and reward seeking).', 'coenen2012'),
    ],
    deficits: [],
    surgery: [
      c('Anterior capsulotomy, anterior cingulotomy, subcaudate tractotomy and limbic leucotomy for depression share connectivity in mediobasal frontal fibres, including the anterior thalamic radiations; lesions of the anterior capsule and subcaudate white matter gave better long-term remission than cingulate lesions.', 'schoenebake2010'),
    ],
    atlas: [],
  },
  {
    id: 'wm_str', name: 'Superior thalamic radiation', abbr: 'STR', aliases: ['superior corticothalamic tract'], type: 'projection', tier: 'extended',
    summary: 'Thalamocortical projection; somatosensory responses from thalamocortical fibres mark a resection limit in parietal awake mapping.',
    course: [
      c('A periventricular white matter bundle, studied together with the corticospinal and dentatorubrothalamic tracts in hydrocephalus.', 'younes2019'),
    ],
    connections: [
      c('Thalamus to cortex; thalamic subregions defined by their cortical connections correspond to histological nuclei.', 'behrens2003'),
    ],
    functions: [
      c('Subcortical stimulation of thalamocortical pathways gave somatosensory responses during inferior parietal glioma surgery.', 'maldonado2011a'),
    ],
    deficits: [
      c('In 9 patients with idiopathic normal pressure hydrocephalus, its increased mean diffusivity, together with ventricular volume, separated them clearly from 13 with Alzheimer’s disease and 20 healthy elderly people.', 'younes2019'),
    ],
    surgery: [
      c('In left inferior parietal gliomas, thalamocortical somatosensory responses were among the subcortical limits of resection.', 'maldonado2011a'),
    ],
    atlas: [],
  },
  {
    id: 'wm_ptr', name: 'Posterior thalamic radiation', abbr: 'PTR', aliases: ['posterior corticothalamic tract'], type: 'projection', tier: 'extended',
    summary: 'Posterior thalamocortical projection; see the measured cortical connections below.',
    course: [
      c('One of the thalamocortical connections that diffusion tractography maps reproducibly between individuals.', 'behrens2003'),
    ],
    connections: [
      c('A cortico-thalamic connection; its integrity was used as a proxy for cortico-thalamic connectivity in a study of attention.', 'menegaux2017'),
    ],
    functions: [
      c('In full-term-born adults, higher fractional anisotropy in the right posterior thalamic radiation went with higher visual short-term memory capacity; in preterm-born adults the relation was reversed.', 'menegaux2017'),
    ],
    deficits: [],
    surgery: [],
    atlas: [],
    measured: ['The atlas file holds only 84 (left) and 94 (right) streamlines, all shown; its shape is less certain than that of the other tracts.'],
  },
  {
    // drawn as a shell from the Pandora atlas, not as HCP-1065 streamlines (which ended 22 mm short of Heschl's gyrus and
    // were withdrawn in the site audit's B4); hidden until asked for (the owner's choices, 23 November 2026). Its card's
    // measured figures come from wm-manifest.json (`shell`), written by pipeline/wm_shell.py
    id: 'wm_ar', name: 'Acoustic radiation', abbr: 'AR', aliases: ['auditory radiation'], type: 'projection', tier: 'extended',
    summary: 'Auditory thalamocortical projection from the medial geniculate nucleus to Heschl’s gyrus, running transversely across the temporal lobe. Drawn as a see-through solid, not as fibres.',
    course: [
      c('A compact bundle running transversely from the midline to the lateral convexity of the posterior temporal lobe; dissection divides it into a genu, stem and fan, each closely related to neighbouring association and projection pathways.', 'maffei2018'),
    ],
    connections: [
      c('Medial geniculate nucleus of the thalamus to the transverse temporal (Heschl’s) gyrus.', 'maffei2019'),
    ],
    functions: [
      c('The thalamocortical projection of the auditory system, relevant to audition and language perception.', 'maffei2019'),
    ],
    deficits: [],
    surgery: [],
    atlas: [
      c('Reconstructing this bundle in vivo with diffusion tractography remains challenging.', 'maffei2019'),
      c('The shell comes from the Pandora atlases: population maps of 216 white-matter bundles from six automated tractography methods, built from 2,443 people.', 'hansen2021'),
      c('The method behind this map, XTRACT, seeds the acoustic radiation in the transverse temporal gyrus with a target covering the medial geniculate nucleus.', 'warrington2020'),
    ],
    offAtFirst: true,
  },
  {
    id: 'wm_cs_a', name: 'Corticostriatal tract, anterior', abbr: 'CStr-A', aliases: ['fronto-striatal fibres'], type: 'projection', tier: 'extended',
    summary: 'Prefrontal projections to the caudate nucleus and anterior striatum.',
    course: [
      c('A projection pathway; in the atlas network, projection pathways form hubs at the thalamus, putamen and brainstem.', 'yeh2018'),
    ],
    connections: [
      c('The caudate nucleus connects with prefrontal cortex, the inferior and middle temporal gyri, the frontal eye fields, cerebellum and thalamus. Dorsolateral prefrontal cortex connects with the dorsal-posterior caudate, ventrolateral prefrontal cortex with the ventral-anterior caudate.', 'leh2007'),
    ],
    functions: [
      c('Cortico-basal ganglia loops are both segregated and overlapping in prefrontal, premotor and motor networks: an anatomical basis for parallel and integrative processing.', 'draganski2008'),
    ],
    deficits: [],
    surgery: [],
    atlas: [],
    measured: [
      'Some of its streamlines run 2 mm or more inside this template’s ventricles: the bundle is an average of young adults laid on a template whose ventricles are wider (measured in the site’s audit, November 2026).',
    ],
  },
  {
    id: 'wm_cs_s', name: 'Corticostriatal tract, superior', abbr: 'CStr-S', aliases: [], type: 'projection', tier: 'extended',
    summary: 'Sensorimotor and premotor projections to the putamen.',
    course: [
      c('A projection pathway; in the atlas network, projection pathways form hubs at the thalamus, putamen and brainstem.', 'yeh2018'),
    ],
    connections: [
      c('The putamen connects with prefrontal cortex, primary motor and somatosensory cortex, SMA, premotor cortex, cerebellum and thalamus. SMA projects to the dorsal-posterior putamen, premotor cortex to the medial putamen and primary motor cortex to the lateral putamen.', 'leh2007'),
    ],
    functions: [
      c('Part of segregated yet overlapping cortico-basal ganglia loops in motor and premotor networks.', 'draganski2008'),
    ],
    deficits: [],
    surgery: [],
    atlas: [],
  },
  {
    id: 'wm_cs_p', name: 'Corticostriatal tract, posterior', abbr: 'CStr-P', aliases: [], type: 'projection', tier: 'extended',
    summary: 'Parietal and occipital projections to the striatum.',
    course: [
      c('The occipital connections of the corticostriatal tract had to be tracked separately to complete it in the atlas.', 'yeh2018'),
    ],
    connections: [
      c('Diffusion tractography links the caudate nucleus with the inferior and middle temporal gyri (not part of the bundle shown).', 'leh2007'),
    ],
    functions: [],
    deficits: [],
    surgery: [],
    atlas: [],
    measured: ['The atlas file holds only 123 (left) and 165 (right) streamlines, all shown. By the atlas’s own table the bundle reaches parietal and occipital areas (BA 5, 7, 17–19, 39), not the temporal ones.'],
  },
  // ---------------------------------------------------------------- posterior fossa tier
  {
    id: 'wm_scp', name: 'Superior cerebellar peduncle', abbr: 'SCP', aliases: ['brachium conjunctivum'], type: 'cerebellar', tier: 'fossa',
    summary: 'The main cerebellar outflow, from the dentate nucleus up to the midbrain; bilateral injury after fourth-ventricle tumour surgery is linked to posterior fossa syndrome.',
    course: [
      c('Dissection divides it into intracerebellar, intermediate and intrategmental segments; its centrifugal bundle ascends towards the midbrain and sinks below the fibres of the lateral lemniscus.', 'perrini2013'),
      c('It is topographically organized: streamlines ending in the superior frontal gyrus lie dorsomedial to those ending in the precentral gyrus.', 'toescu2021'),
    ],
    connections: [
      c('Classical anatomy: neocerebellum to contralateral cerebral cortex through the dentate nucleus, superior cerebellar peduncle, red nucleus and ventrolateral thalamus. Tractography suggests most streamlines through the peduncle reach contralateral associative cortex.', 'palesi2015'),
      // (the site audit's B-020: the alias)
      c('Also named the brachium conjunctivum: it connects the cerebellum with the midbrain and carries mostly efferent fibres from the cerebellar nuclei, with one afferent tract, the anterior spinocerebellar tract.', 'keser2015'),
    ],
    functions: [
      c('Carries the cerebellum’s contribution to cognition as well as motor function, through its connections with associative cortex.', 'palesi2015'),
    ],
    deficits: [
      c('Posterior fossa syndrome: cerebellar dysfunction, oromotor and oculomotor apraxia, emotional lability and mutism after infratentorial injury.', 'morris2009'),
    ],
    surgery: [
      c('In 26 children operated on for embryonal tumours, those who developed posterior fossa syndrome more often had postoperative signal changes in the superior cerebellar peduncles and midbrain, lower anisotropy in both peduncles, and tumours sitting higher in the fourth ventricle.', 'morris2009'),
      c('Damage to the dentato-rubro-thalamo-cortical pathway is implicated in cerebellar mutism syndrome, seen in up to 25% of children after cerebellar tumour resection.', 'toescu2021'),
    ],
    atlas: [],
    measured: [
      'Some of its streamlines run 2 mm or more inside this template’s ventricles: the bundle is an average of young adults laid on a template whose ventricles are wider (measured in the site’s audit, November 2026).','The atlas stores both peduncles in one file; the viewer cuts its streamlines at the midline (x = 0), so each side includes the crossing fibres up to the midline.'],
  },
  {
    id: 'wm_mcp', name: 'Middle cerebellar peduncle', abbr: 'MCP', aliases: ['brachium pontis'], type: 'cerebellar', tier: 'fossa',
    summary: 'The cerebellum’s largest afferent system, carrying pontocerebellar fibres from the contralateral pontine nuclei into the cerebellum.',
    course: [
      c('Dissection divides it into cisternal and intracerebellar segments; its pontocerebellar fibres pass over and lateral to the inferior and superior peduncles.', 'perrini2013'),
    ],
    connections: [
      // (the site audit's B-020: the alias and the summary's “largest”)
      c('Also called the brachium pontis, it is the largest afferent system of the cerebellum, made of pontocerebellar fibres from the contralateral pontine nuclei.', 'jiang2020'),
      c('Pontocerebellar fibres: the second stage of the cortico-ponto-cerebellar pathway, whose first stage is the massive corticopontine projection to the pontine nuclei.', 'perrini2013', 'morecraft2018'),
    ],
    functions: [
      c('Part of large-scale networks linking the cerebellum with frontal and posterior parietal association areas, not only motor cortex.', 'ramnani2012'),
    ],
    deficits: [
      c('In 26 patients with bilateral middle cerebellar peduncle lesions, causes were infarction (35%), Wallerian degeneration after pontine infarction (31%), multiple system atrophy (23%, with cruciform pontine hyperintensity and posterior fossa atrophy), and single cases of neuromyelitis optica, heroin leukoencephalopathy and lymphoma.', 'jiang2020'),
    ],
    surgery: [],
    atlas: [],
    measured: ['The atlas stores the peduncle as one file crossing the pons; the viewer cuts its streamlines at the midline (x = 0).'],
  },
  {
    id: 'wm_icp', name: 'Inferior cerebellar peduncle', abbr: 'ICP', aliases: ['restiform body'], type: 'cerebellar', tier: 'fossa',
    summary: 'Afferent peduncle into the cerebellum, important for coordination and proprioception.',
    course: [
      c('Its larger, lateral part is the restiform body; a smaller juxtarestiform body beside it carries the fibres between the cerebellum and the vestibular nuclei.', 'baud2018', 'keser2015', 'paracuellos2025'),
      c('Dissection divides it into cisternal, ventricular and intracerebellar segments; its centripetal fibres wrap around the radiation of the superior peduncle and the dentate nucleus towards the cortex of the vermis.', 'perrini2013'),
    ],
    connections: [
      c('Centripetal (afferent) fibres directed to the vermis cortex.', 'perrini2013'),
    ],
    functions: [
      c('Involved in coordination of movement and proprioception.', 'jang2020'),
    ],
    deficits: [
      c('In 14 stroke patients with ataxia, ataxia severity correlated with the fibre count of the inferior cerebellar peduncle on the affected side.', 'jang2020'),
    ],
    surgery: [],
    atlas: [],
  },
  {
    id: 'wm_drtt', name: 'Dentato-rubro-thalamic tract, decussating', abbr: 'DRTT', aliases: ['dentato-rubro-thalamo-cortical tract', 'cerebello-thalamo-cortical pathway'], type: 'projection', tier: 'fossa',
    summary: 'Main cerebellar output pathway to the thalamus and cortex; a targeting tract in tremor surgery.',
    course: [
      c('From the dentate nucleus through the superior cerebellar peduncle and red nucleus to the ventrolateral thalamus and on to contralateral cortex.', 'palesi2015'),
    ],
    connections: [
      c('In 30 healthy children the densest connections ran to the precentral and superior frontal gyri, from cerebellar lobules I–IV and IX.', 'toescu2021'),
    ],
    functions: [
      c('The main outflow pathway of the cerebellum, part of a cortico-cerebellar loop involved in cognitive and sensorimotor functions.', 'toescu2021'),
    ],
    deficits: [
      c('Its damage is implicated in cerebellar mutism syndrome after cerebellar tumour resection in children.', 'toescu2021'),
    ],
    surgery: [
      c('Tractographic display of the tract is used to plan stereotactic tremor surgery. The uncrossed part can be shown reliably with about 2 mm mean displacement, which should be allowed for; the crossed (decussating) part could not be reconstructed reliably in single subjects.', 'coenen2021'),
    ],
    atlas: [],
    measured: ['The atlas file holds crossed and uncrossed streamlines; this tract shows the crossed ones, whose upper and lower ends lie on opposite sides of the midline: 1,727 of 3,698 (left) and 652 of 6,984 (right). Left and right are the side of the upper (thalamic and cortical) end. The uncrossed ones are the non-decussating DRTT.'],
  },
  {
    // (the site audit's B4: the atlas file's DRTT split by crossing, as the DBS section shows it; the owner's choice)
    id: 'wm_ndrtt', name: 'Dentato-rubro-thalamic tract, non-decussating', abbr: 'nDRTT', aliases: ['uncrossed DRTT'], type: 'projection', tier: 'fossa',
    summary: 'The uncrossed part of the atlas’s dentato-rubro-thalamic tract: from the dentate nucleus to the thalamus and cortex of the same side.',
    course: [
      c('Tractography renders an uncrossed dentato-rubro-thalamic tract beside the crossed one; the uncrossed one can be depicted with good quality.', 'coenen2021'),
    ],
    connections: [
      c('In stereotactic tractography it is tracked from the dentate nucleus, past the posterolateral red nucleus of the same side, to the precentral gyrus of the same side; the crossed tract goes to the opposite one.', 'coenen2021'),
    ],
    functions: [],
    deficits: [],
    surgery: [
      c('Tractographic display of the tract is used to plan stereotactic tremor surgery. The uncrossed part can be shown reliably with about 2 mm mean displacement, which should be allowed for; the crossed (decussating) part could not be reconstructed reliably in single subjects.', 'coenen2021'),
    ],
    atlas: [],
    measured: ['The uncrossed streamlines of the atlas’s DRTT file, whose upper and lower ends lie on the same side: 1,971 of 3,698 (left) and 6,332 of 6,984 (right). The crossed ones are the decussating DRTT.'],
  },
  {
    id: 'wm_ml', name: 'Medial lemniscus', abbr: 'ML', aliases: [], type: 'projection', tier: 'fossa',
    drawn: WM_DRAWN.wm_ml,
    summary: 'Major ascending sensory pathway through the brainstem tegmentum.',
    course: [
      c('At the pons it lies in the tegmentum, around the middle to medial third between the midline and the lateral border; the spinothalamic tract lies posterolateral to it.', 'jang2013'),
    ],
    connections: [
      c('One of the brainstem pathways reconstructed in a population (HCP-488) tractography atlas and validated with histology.', 'meola2016'),
    ],
    functions: [
      c('A major sensory pathway; in healthy people the non-dominant (right) medial lemniscus showed higher fractional anisotropy.', 'peng2019'),
    ],
    deficits: [],
    surgery: [
      c('Brainstem surgical approaches (supracollicular, infracollicular, lateral mesencephalic, perioculomotor, peritrigeminal, anterolateral medullary and retro-olivary) have been mapped against the medial lemniscus and the other brainstem pathways in a tractography atlas.', 'meola2016'),
    ],
    atlas: [],
    measured: ['Every streamline of the atlas bundle runs on past the thalamus to the cortex around the central sulcus (precentral and postcentral gyri, paracentral lobule), about 138 mm from the medulla (154 mm as drawn here, on through the medulla): it includes the thalamocortical continuation of the lemniscal pathway.'],
  },
  {
    id: 'wm_rst', name: 'Reticulospinal tract', abbr: 'RST', aliases: ['corticoreticulospinal pathway'], type: 'projection', tier: 'fossa',
    drawn: WM_DRAWN.wm_rst,
    summary: 'Descending motor command system from the pontomedullary reticular formation for posture and locomotion.',
    course: [
      c('Arises from the pontomedullary reticular formation, whose command neurons connect monosynaptically with spinal interneurons and motoneurons.', 'brownstone2018'),
    ],
    connections: [
      c('Reticular formation to spinal cord; the reticular formation integrates descending instructions for particular movements.', 'brownstone2018'),
    ],
    functions: [
      c('Postural adjustments, walking and sleep atonia, with roles in both activating and inhibiting movement.', 'brownstone2018'),
      c('The cortical input to it, the corticoreticular tract, may help motor recovery of the paretic leg after stroke, especially when the corticospinal tract is completely injured; its role is not yet clear.', 'jang2022'),
    ],
    deficits: [],
    surgery: [],
    atlas: [],
    measured: [
      'Some of its streamlines run 2 mm or more inside this template’s ventricles: the bundle is an average of young adults laid on a template whose ventricles are wider (measured in the site’s audit, November 2026).','In this atlas the tract’s streamlines run up to the cerebral cortex (mean length about 140 mm), so it includes the cortical (corticoreticular) limb: their upper ends lie in prefrontal cortex (superior and middle frontal gyri; on the right also orbital), not in the motor cortex.'],
  },
  {
    id: 'wm_cpt_f', name: 'Corticopontine tract, frontal', abbr: 'CPT-F', aliases: ['frontopontine tract'], type: 'projection', tier: 'fossa',
    summary: 'Frontal cortex to the pontine nuclei: the first stage of the cortico-ponto-cerebellar pathway.',
    course: [
      // (the site audit's B-020: the alias)
      c('The frontopontine tract runs from the frontal lobe through the anterior limb of the internal capsule to the pontine nuclei; tractography follows it from the medial third of the cerebral peduncle to the middle and superior frontal gyri.', 'zhang2020'),
      c('Ipsilateral corticopontine projections form a massive descending system ending in the pontine nuclei; tract tracing in the macaque shows that motor and premotor cortex also send weaker contralateral projections.', 'morecraft2018'),
    ],
    connections: [
      c('Frontal association areas, not only motor areas, contribute to the cortico-cerebellar system; the claim that lateral prefrontal cortex sends little input to it has been challenged.', 'ramnani2012'),
    ],
    functions: [
      c('In the primate, motor corticopontine projections influence contralateral upper limb movement through the cerebro-cerebellar circuit.', 'morecraft2018'),
      c('The cortico-cerebellar system also serves higher cognitive functions.', 'ramnani2012'),
    ],
    deficits: [
      c('From their findings in the macaque, the authors suggest that contralateral corticopontine projections from the uninjured hemisphere may influence upper limb recovery after unilateral cortical damage.', 'morecraft2018'),
    ],
    surgery: [],
    atlas: [],
  },
  {
    id: 'wm_cpt_p', name: 'Corticopontine tract, parietal', abbr: 'CPT-P', aliases: ['parietopontine tract'], type: 'projection', tier: 'fossa',
    summary: 'Posterior parietal cortex to the pontine nuclei.',
    course: [
      // (the site audit's B-020: the alias)
      c('In tractography the parietopontine and occipitopontine tracts, followed from the laterocaudal third of the cerebral peduncle, pass through the posterior limb and the retrolenticular part of the internal capsule and by the dorsal thalamus.', 'zhang2020'),
      c('Corticopontine tracts are among the brainstem pathways reconstructed in a population tractography atlas and validated with histology.', 'meola2016'),
    ],
    connections: [
      c('Posterior parietal cortex contributes to the cortico-cerebellar system together with frontal association areas.', 'ramnani2012'),
    ],
    functions: [
      c('Connects the cerebellum with parietal association cortex known for higher cognitive functions.', 'ramnani2012'),
    ],
    deficits: [],
    surgery: [],
    atlas: [],
  },
  {
    id: 'wm_cpt_o', name: 'Corticopontine tract, occipital', abbr: 'CPT-O', aliases: ['occipitopontine tract'], type: 'projection', tier: 'fossa',
    summary: 'Occipital cortex to the pontine nuclei.',
    course: [
      // (the site audit's B-020: the alias)
      c('In tractography the parietopontine and occipitopontine tracts, followed from the laterocaudal third of the cerebral peduncle, pass through the posterior limb and the retrolenticular part of the internal capsule and by the dorsal thalamus.', 'zhang2020'),
      c('The temporal and occipital connections of the corticopontine tract had to be tracked separately to complete it in the atlas.', 'yeh2018'),
    ],
    connections: [
      c('Corticopontine tracts are among the brainstem pathways reconstructed in a population tractography atlas and validated with histology.', 'meola2016'),
    ],
    functions: [],
    deficits: [],
    surgery: [],
    atlas: [
      c('The right occipital corticopontine tract could not be reconstructed in one of the 1065 atlas subjects.', 'yeh2022'),
    ],
    measured: ['The right file holds only 242 streamlines, all shown.'],
  },
];
/** Notes shown for every tract: how far a group-average atlas can be trusted. */
export const GENERAL: Claim[] = [
  c('The tracts are a population average of 1065 healthy young adults (Human Connectome Project). About 85% of tract-to-region entries are the same (connected, or not) in more than 95% of people; about 15% vary substantially between individuals and need individual mapping.', 'yeh2022'),
  c('Tractography can still contain errors, such as deviating trajectories, early termination and wrong routing.', 'yeh2022'),
  c('Compared with intraoperative subcortical stimulation in 10 patients, 17 of 21 positive language sites (81%) lay within 6 mm of a DTI fibre tract. A tract missing on tractography may still be there, especially when tumour invades it.', 'leclercq2010'),
  c('Glioma resection with intraoperative stimulation mapping was associated with fewer late severe deficits (3.4% vs 8.2%) and more gross-total resections (75% vs 58%).', 'dewitthamer2012'),
  c('Direct electrical stimulation of white matter in awake patients maps the connectivity behind sensorimotor, visuospatial, language and social-cognitive function in real time.', 'duffau2015'),
];

/** What the measured ends of a bundle's streamlines can and cannot say (the tract cards' "Where its streamlines end"). */
export const ENDS_CAVEATS: Claim[] = [
  c('Tractography streamlines end preferentially on the crowns of gyri rather than on the banks of sulci: shown against myelin-stained histology of a macaque brain, for deterministic and probabilistic tracking, several diffusion models and diffusion weightings, and in very high-resolution data.', 'schilling2018'),
  c('In a tractography challenge on a simulated brain with known tracts (96 submissions from 20 research groups), no submission produced streamlines that kept exactly to the true bundles and ended exactly in their end regions; the authors note that earlier reports had found tract terminations in grey matter to be inaccurate.', 'maierhein2017'),
  c('Tractography cannot confirm that a bundle innervates a region. The atlas paper’s own tract-to-region table counts a region when the bundle overlaps it, to make up for the bias against the banks of sulci, and so also counts regions a bundle only passes: the insula for the IFOF, by its own account.', 'yeh2022'),
];

export const GROUPS: TractGroup[] = [
  {
    id: 'language', kind: 'function', tier: 'core', name: 'Language', hemi: 'L', camera: 'lateral',
    tractIds: ['wm_af', 'wm_slf3', 'wm_slf2', 'wm_fat', 'wm_ifof', 'wm_ilf', 'wm_uf'],
    rationale: [
      c('Seven pathways have been proposed to support language: the SLF and arcuate fasciculus, uncinate fasciculus, extreme capsule, middle longitudinal fasciculus, ILF and IFOF. Their roles are still debated.', 'dick2012'),
      c('Awake mapping in the dominant hemisphere separates a dorsal phonological route (AF: phonemic paraphasia) from a ventral semantic route (IFOF: semantic paraphasia).', 'duffau2008', 'mandonnet2007'),
      c('The AF, SLF II, SLF III and FAT form an “arcuate system” whose members all connect to Broca’s area.', 'yeh2022'),
      c('The left hemisphere is shown first because the AF is strongly left-lateralized; switch to the right with the hemisphere buttons.', 'fernandezmiranda2015'),
    ],
  },
  {
    id: 'visual', kind: 'function', tier: 'core', name: 'Vision', hemi: 'L', camera: 'lateral',
    tractIds: ['wm_or', 'wm_ilf', 'wm_ifof'],
    rationale: [
      c('The optic radiation carries the geniculo-calcarine visual pathway.', 'sherbondy2008'),
      c('The ILF processes visual cues; its disruption causes visual agnosia, prosopagnosia and alexia.', 'herbet2018'),
      c('The IFOF connects the frontal lobe with occipital extrastriate cortex.', 'martino2010'),
    ],
  },
  {
    id: 'motor', kind: 'function', tier: 'core', name: 'Motor and speech initiation', hemi: 'both', camera: 'coronal',
    tractIds: ['wm_cst', 'wm_cbt', 'wm_fat'],
    rationale: [
      c('The corticospinal tract is the principal pathway for voluntary movement.', 'welniarz2017'),
      c('The corticospinal and corticobulbar tracts both fan out from the precentral motor cortex.', 'yeh2018'),
      c('Stimulating the FAT inhibits movement and speech; resection near the left FAT causes transient speech-initiation disorders.', 'kinoshita2015'),
    ],
  },
  {
    id: 'limbic', kind: 'function', tier: 'core', name: 'Memory, emotion and social cognition', hemi: 'L', camera: 'medial',
    tractIds: ['wm_uf', 'wm_cing_fp', 'wm_cing_ph', 'wm_fx'],
    rationale: [
      c('The uncinate fasciculus has proposed roles in episodic memory, language and social-emotional processing.', 'vonderheide2013'),
      c('The dorsal cingulum is linked to executive control, emotion and pain, the parahippocampal cingulum to episodic memory.', 'bubb2018'),
      c('The fornix, part of the Papez circuit, is critical for memory formation.', 'thomas2011'),
    ],
  },
  {
    id: 'slf', kind: 'anatomy', tier: 'core', name: 'SLF–arcuate complex', hemi: 'R', camera: 'lateral',
    tractIds: ['wm_slf1', 'wm_slf2', 'wm_slf3', 'wm_af'],
    rationale: [
      c('Diffusion imaging separates the SLF into four subcomponents, as in non-human primates: SLF I, II and III, and the arcuate fascicle.', 'makris2005'),
      c('The right hemisphere is shown first: its parieto-frontal attention network is larger than the left one.', 'thiebaut2011'),
    ],
  },
  {
    id: 'association', kind: 'anatomy', tier: 'core', name: 'Association tracts', hemi: 'L', camera: 'lateral',
    tractIds: ['wm_af', 'wm_slf1', 'wm_slf2', 'wm_slf3', 'wm_ifof', 'wm_ilf', 'wm_uf', 'wm_fat', 'wm_cing_fp', 'wm_cing_ph'],
    rationale: [c('Association pathways connect disparate cortical areas; tractography atlases group tracts into association, projection and commissural pathways.', 'yeh2018', 'catani2008')],
  },
  {
    id: 'projection', kind: 'anatomy', tier: 'core', name: 'Projection tracts', hemi: 'both', camera: 'coronal',
    tractIds: ['wm_cst', 'wm_cbt', 'wm_or', 'wm_fx'],
    rationale: [c('Projection pathways connect cortical areas with subcortical nuclei and the brainstem; in the atlas network they form hubs at the thalamus, putamen and brainstem.', 'yeh2018')],
  },
  {
    id: 'commissural', kind: 'anatomy', tier: 'core', name: 'Commissural tracts', hemi: 'both', camera: 'axial',
    tractIds: ['wm_cc'],
    rationale: [c('Commissural pathways connect the two hemispheres; the corpus callosum is the one shown here.', 'yeh2018')],
  },
  {
    id: 'all', kind: 'all', tier: 'core', name: 'All core tracts', hemi: 'L', camera: 'lateral',
    tractIds: ['wm_af', 'wm_slf1', 'wm_slf2', 'wm_slf3', 'wm_ifof', 'wm_ilf', 'wm_uf', 'wm_fat', 'wm_cing_fp', 'wm_cing_ph', 'wm_fx', 'wm_or', 'wm_cst', 'wm_cbt', 'wm_cc'],
    rationale: [],
  },
  // ---------------------------------------------------------------- extended tier
  {
    id: 'ext_language', kind: 'function', tier: 'extended', name: 'Language and hearing', hemi: 'L', camera: 'lateral',
    tractIds: ['wm_emc', 'wm_mdlf', 'wm_tpat', 'wm_ar'],
    rationale: [
      c('The extreme capsule and middle longitudinal fasciculus are among the pathways proposed to support language; their roles are debated.', 'dick2012'),
      c('Stimulating and resecting the left MdLF did not disturb language, so it is not essential for it.', 'dewitthamer2011'),
      c('The acoustic radiation carries auditory signals to Heschl’s gyrus; the MdLF may belong to the auditory “where” pathway.', 'maffei2019', 'wang2013'),
    ],
  },
  {
    id: 'ext_posterior', kind: 'anatomy', tier: 'extended', name: 'Posterior ventral system', hemi: 'L', camera: 'lateral',
    tractIds: ['wm_mdlf', 'wm_tpat', 'wm_vof'],
    rationale: [
      c('By their cortical connections the MdLF, TPAT, VOF and ILF form a posterior ventral system (the ILF is a core tract, shown under Vision).', 'yeh2022'),
      c('The TPAT and VOF are spatially separate vertical tracts in the posterior hemisphere.', 'panesar2019'),
    ],
  },
  {
    id: 'ext_thalamic', kind: 'anatomy', tier: 'extended', name: 'Thalamic radiations', hemi: 'L', camera: 'lateral',
    tractIds: ['wm_atr', 'wm_str', 'wm_ptr', 'wm_ar'],
    rationale: [
      c('Diffusion tractography maps the connections between thalamus and cortex, reproducibly between individuals.', 'behrens2003'),
      c('The acoustic radiation is the auditory thalamocortical projection, from the medial geniculate nucleus.', 'maffei2019'),
    ],
  },
  {
    id: 'ext_commissural', kind: 'anatomy', tier: 'extended', name: 'Anterior commissure', hemi: 'both', camera: 'axial',
    tractIds: ['wm_ac'],
    rationale: [c('The commissural pathways comprise the corpus callosum (core) and the anterior and posterior commissures.', 'yeh2018')],
  },
  {
    id: 'ext_striatal', kind: 'anatomy', tier: 'extended', name: 'Corticostriatal tracts', hemi: 'L', camera: 'lateral',
    tractIds: ['wm_cs_a', 'wm_cs_s', 'wm_cs_p'],
    rationale: [
      c('Tractography reproduces the frontal-striatal topography known from animal studies: prefrontal cortex to the caudate, sensorimotor and premotor cortex to the putamen.', 'leh2007'),
      c('Cortex–basal ganglia loops are segregated with overlap, supporting both parallel and integrative networks.', 'draganski2008'),
      c('In awake surgery, stimulating a fronto-striatal tract inhibited movement, and resection close to it was followed by transient disorders of movement initiation.', 'kinoshita2015'),
    ],
  },
  {
    id: 'ext_all', kind: 'all', tier: 'extended', name: 'All extended tracts', hemi: 'L', camera: 'lateral',
    tractIds: ['wm_mdlf', 'wm_tpat', 'wm_vof', 'wm_emc', 'wm_ac', 'wm_atr', 'wm_str', 'wm_ptr', 'wm_ar', 'wm_cs_a', 'wm_cs_s', 'wm_cs_p'],
    rationale: [],
  },
  // ---------------------------------------------------------------- posterior fossa tier
  {
    id: 'fossa_loop', kind: 'function', tier: 'fossa', name: 'Cerebro-cerebellar loop', hemi: 'L', camera: 'lateral',
    tractIds: ['wm_cpt_f', 'wm_cpt_p', 'wm_cpt_o', 'wm_mcp', 'wm_scp', 'wm_drtt'],
    rationale: [
      c('Cortex reaches the cerebellum through the corticopontine projection to the pontine nuclei.', 'morecraft2018'),
      c('The cerebellum returns to contralateral cortex through the dentate nucleus, superior cerebellar peduncle, red nucleus and ventrolateral thalamus, mostly to associative areas.', 'palesi2015'),
      c('Frontal and posterior parietal association areas take part in this system, which is not only motor.', 'ramnani2012'),
    ],
  },
  {
    id: 'fossa_peduncles', kind: 'anatomy', tier: 'fossa', name: 'Cerebellar peduncles', hemi: 'both', camera: 'posteriorOblique', radius: 40,
    tractIds: ['wm_scp', 'wm_mcp', 'wm_icp'],
    rationale: [
      c('Fibre dissection divides each peduncle into segments and shows how they relate: the middle peduncle’s fibres pass over and lateral to the inferior and superior peduncles.', 'perrini2013'),
    ],
  },
  {
    id: 'fossa_brainstem', kind: 'anatomy', tier: 'fossa', name: 'Brainstem long tracts', hemi: 'both', camera: 'coronal',
    tractIds: ['wm_ml', 'wm_rst', 'wm_drtt', 'wm_ndrtt'],
    rationale: [
      c('The brainstem leaves little room between nuclei and tracts; a population tractography atlas maps its pathways against the classic surgical approaches.', 'meola2016'),
      c('The corticospinal tract, a core tract, also runs through the brainstem: most of its axons cross at the pyramidal decussation.', 'welniarz2017'),
    ],
  },
  {
    id: 'fossa_all', kind: 'all', tier: 'fossa', name: 'All posterior fossa tracts', hemi: 'both', camera: 'posteriorOblique',
    tractIds: ['wm_scp', 'wm_mcp', 'wm_icp', 'wm_drtt', 'wm_ndrtt', 'wm_ml', 'wm_rst', 'wm_cpt_f', 'wm_cpt_p', 'wm_cpt_o'],
    rationale: [],
  },
];
