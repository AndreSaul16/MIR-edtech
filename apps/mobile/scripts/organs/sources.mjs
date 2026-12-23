/**
 * Qué mallas del Human Reference Atlas (CC BY 4.0) forman cada estructura de la app.
 *
 * Marco del atlas: +x = izquierda del paciente, +y = arriba, +z = delante.
 *
 * Errores del atlas corregidos aquí, medidos sobre la geometría (no los «arregles»
 * volviendo al nombre original):
 *  - Cerebro: las mallas «_R» están en +x, o sea en la izquierda del paciente (el ojo
 *    izquierdo del mismo atlas está en +x). Se usan las «_R» como hemisferio izquierdo.
 *  - Cerebro: ocho etiquetas están corridas respecto a su malla. Se asignan por posición;
 *    ver MISLABELLED.
 *  - Corazón: «left_posterior_descending_branch_of_circumflex…» nace de la coronaria
 *    derecha (0,0 mm) y no de la circunfleja (58,5 mm). Es un corazón de dominancia derecha.
 */
const CDN = 'https://cdn.humanatlas.io/digital-objects/ref-organ';
export const FILES = {
  'heart-f': `${CDN}/heart-female/v1.3/assets/3d-vh-f-heart.glb`,
  vasc: `${CDN}/blood-vasculature-female/v1.3/assets/3d-vh-f-blood-vasculature.glb`,
  'kidney-l': `${CDN}/kidney-female-left/v1.3/assets/3d-vh-f-kidney-l.glb`,
  ureter: `${CDN}/ureter-female-left/v1.2/assets/3d-vh-f-ureter-l.glb`,
  lung: `${CDN}/lung-female/v1.4/assets/3d-vh-f-lung.glb`,
  trachea: `${CDN}/trachea-female/v1.1/assets/3d-vh-f-trachea.glb`,
  bronchus: `${CDN}/main-bronchus-female/v1.1/assets/3d-vh-f-main-bronchus.glb`,
  liver: `${CDN}/liver-female/v1.2/assets/3d-vh-f-liver.glb`,
  brain: `${CDN}/brain-female/v1.4/assets/3d-allen-f-brain.glb`,
  eye: `${CDN}/eye-female-left/v1.3/assets/3d-vh-f-eye-l.glb`,
};

/** Nombre de la malla en el atlas -> lo que es de verdad según su posición. */
export const MISLABELLED = {
  optic_radiation: 'putamen posteroventral',
  posteroventral_putamen: 'giro paracingulado',
  atrium_of_lateral_ventricle: 'giro rostral',
  paracingulate_gyrus: 'giro frontomarginal',
  rostral_gyrus: 'polo frontal',
  frontomarginal_gyrus: 'giro perirrinal',
  frontal_pole: 'radiación óptica',
  perirhinal_gyrus_rostral_part_of_FuGt: 'atrio del ventrículo lateral',
};

const abc = (prefix, letters) => [...letters].map((l) => `${prefix}_${l}`);
/** «_R» del atlas = izquierda del paciente. */
const left = (...names) => names.map((n) => `${n}_R`);
const s = (file, nodes, tris, clip) => ({ file, nodes, tris, clip });

const FRONTAL = ['superior_frontal_gyrus', 'middle_frontal_gyrus', 'gyrus_rectus_straight_gyrus', 'medial_orbital_gyrus', 'anterior_intermediate_orbital_gyrus', 'posterior_intermediate_orbital_gyrus', 'lateral_orbital_gyrus', 'frontal_operculum', 'subcallosal_gyrus_parolfactory_gyrus', 'posteroventral_putamen', 'atrium_of_lateral_ventricle', 'paracingulate_gyrus', 'rostral_gyrus'];
const PARIETAL = ['supraparietal_lobule', 'supramarginal_gyrus', 'angular_gyrus', 'precuneus', 'parietal_operculum'];
const TEMPORAL = ['superior_temporal_gyrus', 'middle_temporal_gyrus', 'inferior_temporal_gyrus', 'occipitotemporal_fusiform_gyrus_temporal_part', 'transverse_temporal_gyrus_Heschls_gyrus', 'planum_temporale', 'temporal_pole', 'planum_polare', 'anterior_parahippocampal_gyrus', 'posterior_parahippocampal_gyrus', 'frontomarginal_gyrus'];
const OCCIPITAL = ['occipital_pole', 'cuneus', 'lingual_gyrus_medial_occipitotemporal_gyrus', 'lateral_occipitotemporal_fusiform_gyrus_occipital_part', 'inferior_occipital_gyrus', 'superior_occipital_gyrus'];
const MOTOR = ['primary_motor_cortex', 'paracentral_lobule_rostral_part'];
const SENSITIVA = ['postcentral_gyrus', 'paracentral_lobule_caudal_part'];
const BROCA = ['inferior_frontal_gyrus_triangular_part', 'inferior_frontal_gyrus_opercular_part'];
const CINGULO = ['cingulate_gyrus_rostral_anterior_part', 'cingulate_gyrus_caudal_posterior_part'];
const INSULA = ['long_insular_gyri', 'short_insular_gyri'];
const both = (...names) => names.flatMap((n) => [`${n}_L`, `${n}_R`]);

/**
 * Piezas que encierran un volumen y al cortarlas se pintan macizas. Fuera quedan las abiertas
 * (vasos, aurícula izquierda, columnas renales, tálamo) y los lóbulos del pulmón y segmentos del hígado:
 * además de abiertos, macizos taparían los bronquios y vasos de dentro. El vítreo tampoco: escondería la retina.
 */
export const MACIZAS = {
  corazon: ['auricula_derecha', 'ventriculo_derecho', 'ventriculo_izquierdo', 'tabique_interventricular', 'papilar_anterolateral', 'papilar_posteromedial', 'papilares_derechos'],
  rinon: ['capsula', 'corteza', 'piramides'],
  ojo: ['cornea', 'esclera', 'coroides', 'retina', 'macula', 'cristalino'],
  cerebro: ['lobulo_frontal', 'corteza_motora', 'area_broca', 'corteza_somatosensitiva', 'lobulo_parietal', 'lobulo_temporal', 'lobulo_occipital', 'insula', 'giro_cingulado', 'hemisferio_derecho', 'hipocampo', 'caudado', 'putamen', 'globo_palido', 'nucleo_subtalamico', 'sustancia_negra', 'cuerpo_calloso', 'mesencefalo', 'protuberancia', 'bulbo', 'cerebelo'],
};
/** Sus huecos son la unión con la pieza vecina (papilares con su pared, pirámides con su papila) o grietas de 0,1 mm (cerebelo): se cierran ahí. */
export const TAPAR = ['ventriculo_derecho', 'papilares_derechos', 'piramides', 'cerebelo'];

export const ORGANS = {
  corazon: {
    auricula_derecha: s('heart-f', ['right_cardiac_atrium'], 5000),
    auricula_izquierda: s('heart-f', ['left_cardiac_atrium'], 5000),
    ventriculo_derecho: s('heart-f', ['right_ventricle'], 8000),
    ventriculo_izquierdo: s('heart-f', ['left_ventricle'], 7000),
    tabique_interventricular: s('heart-f', ['interventricular_septum'], 6000),
    valvula_tricuspide: s('heart-f', ['tricuspid_valve'], 4000),
    valvula_pulmonar: s('heart-f', ['pulmonary_valve'], 1700),
    valvula_mitral: s('heart-f', ['mitral_valve'], 1900),
    valvula_aortica: s('heart-f', ['aortic_valve'], 2500),
    papilar_anterolateral: s('heart-f', ['papillary_muscle_of_heart_antlat'], 1500),
    papilar_posteromedial: s('heart-f', ['papillary_muscle_of_heart_posmed'], 1500),
    papilares_derechos: s('heart-f', ['papillary_muscle_of_heart_ant', 'papillary_muscle_of_heart_med', 'papillary_muscle_of_heart_pos'], 850),
    aorta: s('vasc', ['ascending_aorta', 'aortic_arch', 'brachiocephalic_artery_a', 'left_common_carotid_artery_a', 'left_subclavian_artery_a'], 5500),
    tronco_pulmonar: s('vasc', ['pulmonary_trunk', 'pulmonary_artery_L', 'pulmonary_artery_R'], 4500),
    vena_cava_superior: s('vasc', ['superior_vena_cava'], 1800),
    vena_cava_inferior: s('vasc', ['inferior_vena_cava_a'], 1800),
    venas_pulmonares: s('vasc', ['pulmonary_vein_L_sup', 'pulmonary_vein_L_inf', 'pulmonary_vein_R_sup', 'pulmonary_vein_R_inf'], 4000),
    tronco_coronario_izquierdo: s('vasc', ['left_coronary_artery'], 600),
    descendente_anterior: s('vasc', ['left_anterior_descending_artery', 'diagonal_branch_of_left_anterior_descending_artery'], 3000),
    circunfleja: s('vasc', ['left_circumflex_artery', 'left_marginal_branch'], 2200),
    coronaria_derecha: s('vasc', ['right_coronary_artery', 'right_marginal_artery', 'posterior_left_ventricular_branch'], 4500),
    descendente_posterior: s('vasc', ['left_posterior_descending_branch_of_circumflex_branch_of_left_coronary_artery'], 1800),
    seno_coronario: s('vasc', ['coronary_sinus'], 2200),
    venas_cardiacas: s('vasc', ['great_cardiac_vein', 'middle_cardiac_vein', 'small_cardiac_vein', 'anterior_cardiac_vein', 'posterior_vein_of_left_ventricle', 'left_marginal_vein'], 9000),
  },
  rinon: {
    capsula: s('kidney-l', ['kidney_capsule_L'], 6000),
    corteza: s('kidney-l', ['outer_cortex_of_kidney_L'], 8000),
    columnas_renales: s('kidney-l', ['renal_column_L'], 12000),
    piramides: s('kidney-l', abc('renal_pyramid_L', 'abcdefghijk'), 11000),
    papilas: s('kidney-l', abc('renal_papilla_L', 'abcdefghijk'), 740),
    calices: s('ureter', [...abc('minor_calyx_L', 'abcdefghij'), ...abc('major_calyx_L', 'abcd')], 9000),
    pelvis_renal: s('ureter', ['renal_pelvis_L'], 2500),
    ureter: s('ureter', ['left_ureter'], 2500, { minY: 0.165 }),
    arteria_renal: s('vasc', ['left_renal_artery'], 4000),
    vena_renal: s('vasc', ['left_renal_vein'], 2600),
  },
  pulmon: {
    traquea: s('trachea', ['trachea', 'tracheal_cartilage', 'carina'], 18000, { maxY: 0.6 }),
    bronquio_derecho: s('bronchus', ['right_main_bronchus', 'cartilage_of_main_bronchus_R'], 10000),
    bronquio_izquierdo: s('bronchus', ['left_main_bronchus', 'cartilage_of_main_bronchus_L'], 10000),
    arbol_bronquial: s('lung', ['left_superior_lobar_bronchus', 'left_inferior_lobar_bronchus', 'left_anterior_basal_bronchus', 'left_lingula_superior_bronchus', 'left_apical_bronchus', 'left_posterior_basal_bronchus', 'left_medial_basal_bronchus', 'left_superior_bronchus', 'left_anterior_bronchus', 'left_posterior_bronchus', 'left_lateral_basal_bronchus', 'left_lingula_inferior_bronchi', 'right_middle_lobar_bronchus', 'right_superior_lobar_bronchus', 'right_inferior_lobar_bronchus', 'right_anterior_bronchus', 'right_lateral_basal_bronchus', 'right_lateral_bronchus', 'right_medial_bronchus', 'right_medial_basal_bronchus', 'right_posterior_basal_bronchus', 'right_posterior_bronchus', 'right_superior_bronchus', 'right_apical_bronchus', 'right_anterior_basal_bronchus'], 14000),
    lobulo_superior_derecho: s('lung', ['right_anterior_bronchopulmonary_segm', 'right_posterior_bronchopulmonary_segment'], 3900),
    segmento_apical_derecho: s('lung', ['right_apical_bronchopulmonary_segment'], 1176),
    lobulo_medio: s('lung', ['right_medial_bronchopulmonary_segment', 'right_lateral_bronchopulmonary_segmennt'], 3000),
    lobulo_inferior_derecho: s('lung', ['right_medial_basal_bronchopulmonary_segment', 'right_posterior_basal_bronchopulmonary_segment', 'right_anterior_basal_bronchopulmonary_segment', 'right_lateral_basal_bronchopulmonary_segment'], 5000),
    segmento_superior_derecho: s('lung', ['right_superior_bronchopulmonary_segment'], 2158),
    lobulo_superior_izquierdo: s('lung', ['left_anterior_bronchopulmonary_segment', 'left_apical_bronchopulmonary_segment', 'left_posterior_bronchopulmonary_segment'], 2500),
    lingula: s('lung', ['lingula_superior_bronchopulmonary_segment', 'lingula_inferior_bronchopulmonary_segment'], 2450),
    lobulo_inferior_izquierdo: s('lung', ['left_superior_bronchopulmonary_segment', 'left_posterior_basal_bronchopulmonary_segment', 'left_anterior_basal_bronchopulmonary_segment', 'left_lateral_basal_bronchopulmonary_segment', 'left_medial_basal_bronchopulmonary_segment'], 6000),
  },
  higado: {
    segmento_1: s('liver', ['caudate_lobe'], 4000),
    segmento_2: s('liver', ['left_superomedial_segment'], 4000),
    segmento_3: s('liver', ['left_anterolateral_segment'], 3500),
    segmento_4: s('liver', ['left_superomedial_segment1', 'left_inferomedial_segment', 'quadrate_lobe'], 5500),
    segmento_5: s('liver', ['right_anteroinferior_segment'], 2400),
    segmento_6: s('liver', ['right_posteroinferior_segment'], 2400),
    segmento_7: s('liver', ['right_posterosuperior_segment'], 3000),
    segmento_8: s('liver', ['right_anterosuperior_segment'], 2550),
    ligamento_falciforme: s('liver', ['falciform_ligament'], 516),
    ligamento_redondo: s('liver', ['round_ligament_of_liver'], 558),
    vena_porta: s('vasc', ['hepatic_portal_vein', 'right_branch_of_portal_vein', 'left_branch_of_portal_vein'], 4000),
    arteria_hepatica: s('vasc', ['proper_hepatic_artery', 'common_hepatic_artery', 'right_hepatic_artery', 'left_hepatic_artery', 'middle_hepatic_artery_branch_of_left_hepatic_artery', 'posterior_segmental_right_hepatic_artery', 'anterior_segmental_right_hepatic_artery'], 3500),
    venas_suprahepaticas: s('vasc', ['right_hepatic_vein', 'middle_hepatic_vein', 'left_hepatic_vein'], 2500),
    vena_cava_inferior: s('vasc', ['inferior_vena_cava_a', 'inferior_vena_cava_b'], 3000, { minY: 0.25, maxY: 0.42 }),
  },
  cerebro: {
    lobulo_frontal: s('brain', left(...FRONTAL), 32000),
    corteza_motora: s('brain', left(...MOTOR), 12000),
    area_broca: s('brain', left(...BROCA), 8000),
    corteza_somatosensitiva: s('brain', left(...SENSITIVA), 10000),
    lobulo_parietal: s('brain', left(...PARIETAL), 22000),
    lobulo_temporal: s('brain', left(...TEMPORAL), 24000),
    lobulo_occipital: s('brain', left(...OCCIPITAL), 18000),
    insula: s('brain', left(...INSULA), 2698),
    giro_cingulado: s('brain', left(...CINGULO), 7000),
    hemisferio_derecho: s('brain', [...FRONTAL, ...PARIETAL, ...TEMPORAL, ...OCCIPITAL, ...MOTOR, ...SENSITIVA, ...BROCA, ...CINGULO].map((n) => `${n}_L`), 52000),
    hipocampo: s('brain', left('head_of_hippocampus', 'body_of_hippocampus', 'tail_of_hippocampus'), 1400),
    amigdala: s('brain', left('amygdaloid_complex'), 680),
    caudado: s('brain', left('head_of_caudate', 'body_of_caudate', 'tail_of_caudate'), 4784),
    putamen: s('brain', left('putamen', 'optic_radiation'), 1900),
    globo_palido: s('brain', left('external_segment_of_globus_pallidus', 'internal_segment_of_globus_pallidus'), 1090),
    talamo: s('brain', left('thalamus'), 5000),
    nucleo_subtalamico: s('brain', left('subthalamic_nucleus'), 204),
    sustancia_negra: s('brain', left('substantia_nigra'), 118),
    cuerpo_calloso: s('brain', both('corpus_callosum'), 8000),
    mesencefalo: s('brain', both('midbrain_tegmentum', 'cerebral_peduncle_crus_cerebri', 'superior_colliculus', 'inferior_colliculus'), 2600),
    protuberancia: s('brain', both('basilar_part_of_pons', 'pontine_tegmentum'), 2800),
    bulbo: s('brain', both('pyramidal_part_of_medulla_oblongata', 'tegmentum_of_medulla_oblongata', 'inferior_olive'), 1700),
    cerebelo: s('brain', both('lateral_hemisphere_of_cerebellum', 'paravermis_of_cerebellum', 'cerebellar_vermis'), 32000),
  },
  ojo: {
    cornea: s('eye', ['cornea_L'], 2500),
    esclera: s('eye', ['sclera_L'], 6000),
    coroides: s('eye', ['optic_choroid_L'], 12100),
    retina: s('eye', ['retina_L'], 6000),
    macula: s('eye', ['macula_lutea_L', 'fovea_L'], 1200),
    papila_optica: s('eye', ['optic_disc_L'], 1500),
    iris: s('eye', ['iris_L'], 15000),
    cristalino: s('eye', ['lens_L'], 1684),
    zonula: s('eye', ['suspensory_ligament_of_lens_L'], 6000),
    cuerpo_ciliar: s('eye', ['ciliary_body_L', 'ciliary_processes_L'], 27000),
    malla_trabecular: s('eye', ['trabecular_meshwork_L'], 5000),
    canal_schlemm: s('eye', ['schlemms_canal_L'], 3000),
    humor_vitreo: s('eye', ['vitreous_humor_L'], 4000),
  },
};
