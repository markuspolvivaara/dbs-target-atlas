/**
 * How four of the white-matter section's tracts are drawn in the brainstem (December 2026; the texts are the owner's, of
 * 29 December 2026): said on their cards here and in the brainstem section, which shows them too. Three were moved
 * (pipeline/brainstem_positions.py), one was not and says so. The references are in both sections' lists, under the same ids.
 */
export interface DrawnNote { text: string; refIds: string[] }

export const WM_DRAWN: Record<string, DrawnNote[]> = {
  wm_ml: [{ text: 'Below the midbrain this bundle has been moved. The tractography atlas (HCP-1065) carries it 7 to 9 mm from the midline through the lower pons and ends at the top of the medulla. Here it follows the lemniscus of two anatomical atlases, NextBrain (Casamitjana 2025) and Rushmore 2020: a sideways band in the lower pons, then an upright band beside the midline between the olives. Below z −50 mm, and for some lines from higher up, its course is drawn, not tracked.',
    refIds: ['casamitjana2025', 'rushmore2020'] }],
  wm_cst: [{ text: 'The lowest centimetre has been drawn together into the pyramid; the atlas’s lines scatter behind it there.', refIds: [] }],
  wm_cbt: [{ text: 'The lowest centimetre has been drawn together into the pyramid, as for the corticospinal tract; the atlas’s lines scatter behind it there. At least some of the corticobulbar fibres to the facial nucleus go down with the corticospinal tract into the medulla before they cross and turn up again (Kanbayashi 2021). The fibres that leave for the nuclei are not drawn.',
    refIds: ['kanbayashi2021'] }],
  wm_rst: [{ text: 'Some of its lines run along the floor of the fourth ventricle and through the vestibular nuclei as drawn here; that is not so in life.', refIds: [] }],
};
