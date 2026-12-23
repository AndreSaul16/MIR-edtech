/**
 * BodyParts3D -> capa y nombre en español. Devuelve undefined si la pieza no se publica.
 * Corrige la capa de origen: hay músculos en «skeletal», ventrículos cerebrales en «cardiac»…
 */
const ORDINAL = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };
const FEM = ['', 'Primera', 'Segunda', 'Tercera', 'Cuarta', 'Quinta', 'Sexta', 'Séptima', 'Octava', 'Novena', 'Décima', 'Undécima', 'Duodécima'];
const MASC = ['', 'Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo', 'Octavo', 'Noveno', 'Décimo', 'Undécimo', 'Duodécimo'];
const DEDO = { thumb: 'del pulgar', 'index finger': 'del índice', 'middle finger': 'del dedo medio', 'ring finger': 'del anular', 'little finger': 'del meñique', 'big toe': 'del dedo gordo del pie', 'second toe': 'del segundo dedo del pie', 'third toe': 'del tercer dedo del pie', 'fourth toe': 'del cuarto dedo del pie', 'little toe': 'del quinto dedo del pie' };
const FALANGE = { proximal: 'proximal', middle: 'media', distal: 'distal' };
const REGION = { cervical: 'C', thoracic: 'T', lumbar: 'L' };
const DIENTE = { 'central secondary incisor': 'Incisivo central', 'lateral secondary incisor': 'Incisivo lateral', 'secondary canine': 'Canino', 'first secondary premolar': 'Primer premolar', 'second secondary premolar': 'Segundo premolar', 'first secondary molar': 'Primer molar', 'second secondary molar': 'Segundo molar' };

const HUESOS = {
  atlas: 'Atlas (C1)', axis: 'Axis (C2)', 'body of sternum': 'Cuerpo del esternón', manubrium: 'Manubrio del esternón', 'xiphoid process': 'Apófisis xifoides',
  ethmoid: 'Etmoides', 'frontal bone': 'Frontal', 'hyoid bone': 'Hioides', mandible: 'Mandíbula', maxilla: 'Maxilar', 'nasal bone': 'Hueso nasal', 'occipital bone': 'Occipital', 'palatine bone': 'Palatino', 'parietal bone': 'Parietal', 'sphenoid bone': 'Esfenoides', 'temporal bone': 'Temporal', vomer: 'Vómer', 'zygomatic bone': 'Cigomático', 'lacrimal bone': 'Hueso lagrimal', 'inferior nasal concha': 'Cornete inferior',
  sacrum: 'Sacro', 'hip bone': 'Coxal', clavicle: 'Clavícula', scapula: 'Escápula', humerus: 'Húmero', radius: 'Radio', ulna: 'Cúbito',
  scaphoid: 'Escafoides', lunate: 'Semilunar', triquetral: 'Piramidal', pisiform: 'Pisiforme', trapezium: 'Trapecio (carpo)', trapezoid: 'Trapezoide', capitate: 'Hueso grande', hamate: 'Ganchoso',
  femur: 'Fémur', patella: 'Rótula', tibia: 'Tibia', fibula: 'Peroné', talus: 'Astrágalo', calcaneus: 'Calcáneo', 'navicular bone of foot': 'Navicular', 'cuboid bone': 'Cuboides', 'medial cuneiform bone': 'Cuña medial', 'intermediate cuneiform bone': 'Cuña intermedia', 'lateral cuneiform bone': 'Cuña lateral', 'sesamoid bone of foot': 'Sesamoideo del pie',
  'cricoid cartilage': 'Cartílago cricoides', 'thyroid cartilage': 'Cartílago tiroides', 'arytenoid cartilage': 'Cartílago aritenoides',
};

const MUSCULOS = {
  'abdominal part of pectoralis major': 'Pectoral mayor (porción abdominal)', 'clavicular part of pectoralis major': 'Pectoral mayor (porción clavicular)', 'sternocostal part of pectoralis major': 'Pectoral mayor (porción esternocostal)', 'pectoralis minor': 'Pectoral menor',
  'acromial part of deltoid': 'Deltoides (porción acromial)', 'clavicular part of deltoid': 'Deltoides (porción clavicular)', 'spinal part of deltoid': 'Deltoides (porción espinal)',
  'ascending part of trapezius': 'Trapecio (porción ascendente)', 'descending part of trapezius': 'Trapecio (porción descendente)', 'transverse part of trapezius': 'Trapecio (porción transversa)',
  diaphragm: 'Diafragma', 'external anal sphincter': 'Esfínter anal externo', 'external intercostal muscle': 'Intercostales externos', 'internal intercostal muscle': 'Intercostales internos', 'innermost intercostal muscle': 'Intercostales íntimos', 'external oblique': 'Oblicuo externo del abdomen', 'transversus thoracis': 'Transverso del tórax',
  'levator scapulae': 'Elevador de la escápula', 'rhomboid major': 'Romboides mayor', 'rhomboid minor': 'Romboides menor', 'serratus anterior': 'Serrato anterior', 'serratus posterior inferior': 'Serrato posterior inferior', 'serratus posterior superior': 'Serrato posterior superior', subclavius: 'Subclavio', 'latissimus dorsi': 'Dorsal ancho',
  supraspinatus: 'Supraespinoso', 'infraspinatus muscle': 'Infraespinoso', 'teres minor': 'Redondo menor', 'teres major': 'Redondo mayor', subscapularis: 'Subescapular',
  'long head of biceps brachii': 'Bíceps braquial (cabeza larga)', 'short head of biceps brachii': 'Bíceps braquial (cabeza corta)', brachialis: 'Braquial', coracobrachialis: 'Coracobraquial', 'long head of triceps brachii': 'Tríceps braquial (cabeza larga)', 'lateral head of triceps brachii': 'Tríceps braquial (cabeza lateral)', 'medial head of triceps brachii': 'Tríceps braquial (cabeza medial)', anconeus: 'Ancóneo',
  brachioradialis: 'Braquiorradial', 'humeral head of pronator teres': 'Pronador redondo (cabeza humeral)', 'ulnar head of pronator teres': 'Pronador redondo (cabeza cubital)', 'pronator quadratus': 'Pronador cuadrado', supinator: 'Supinador', 'palmaris longus': 'Palmar largo',
  'humeral head of flexor carpi ulnaris': 'Flexor cubital del carpo (cabeza humeral)', 'ulnar head of flexor carpi ulnaris': 'Flexor cubital del carpo (cabeza cubital)', 'flexor carpi radialis': 'Flexor radial del carpo', 'flexor digitorum superficialis': 'Flexor superficial de los dedos', 'flexor digitorum profundus': 'Flexor profundo de los dedos', 'flexor pollicis longus': 'Flexor largo del pulgar', 'flexor pollicis brevis': 'Flexor corto del pulgar', 'superficial head of flexor pollicis brevis': 'Flexor corto del pulgar (cabeza superficial)',
  'extensor carpi radialis longus': 'Extensor radial largo del carpo', 'extensor carpi radialis brevis': 'Extensor radial corto del carpo', 'extensor carpi ulnaris': 'Extensor cubital del carpo', 'extensor digitorum': 'Extensor de los dedos', 'extensor digiti minimi': 'Extensor del meñique', 'extensor indicis': 'Extensor del índice', 'extensor pollicis longus': 'Extensor largo del pulgar', 'extensor pollicis brevis': 'Extensor corto del pulgar', 'abductor pollicis longus': 'Abductor largo del pulgar', 'abductor pollicis brevis': 'Abductor corto del pulgar', 'opponens pollicis': 'Oponente del pulgar', 'oblique head of adductor pollicis': 'Aductor del pulgar (cabeza oblicua)', 'transverse head of adductor pollicis': 'Aductor del pulgar (cabeza transversa)',
  'abductor digiti minimi of hand': 'Abductor del meñique', 'flexor digiti minimi brevis of hand': 'Flexor corto del meñique', 'opponens digiti minimi of hand': 'Oponente del meñique', 'set of dorsal interossei of hand': 'Interóseos dorsales de la mano', 'set of palmar interossei of hand': 'Interóseos palmares', 'set of lumbricals of hand': 'Lumbricales de la mano',
  iliacus: 'Ilíaco', 'psoas major': 'Psoas mayor', 'gluteus maximus': 'Glúteo mayor', 'gluteus medius': 'Glúteo medio', 'gluteus minimus': 'Glúteo menor', 'tensor fasciae latae': 'Tensor de la fascia lata', 'iliotibial tract': 'Tracto iliotibial', piriformis: 'Piriforme', 'obturator internus': 'Obturador interno', 'obturator externus': 'Obturador externo', 'gemellus superior': 'Gemelo superior', 'gemellus inferior': 'Gemelo inferior', 'quadratus femoris': 'Cuadrado femoral', 'quadratus lumborum': 'Cuadrado lumbar',
  'rectus femoris': 'Recto femoral', 'vastus lateralis': 'Vasto lateral', 'vastus medialis': 'Vasto medial', 'vastus intermedius': 'Vasto intermedio', sartorius: 'Sartorio', gracilis: 'Grácil', pectineus: 'Pectíneo', 'adductor longus': 'Aductor largo', 'adductor brevis': 'Aductor corto', 'adductor magnus': 'Aductor mayor', 'adductor minimus': 'Aductor mínimo',
  'long head of biceps femoris': 'Bíceps femoral (cabeza larga)', 'short head of biceps femoris': 'Bíceps femoral (cabeza corta)', semitendinosus: 'Semitendinoso', semimembranosus: 'Semimembranoso',
  'lateral head of gastrocnemius': 'Gastrocnemio lateral', 'medial head of gastrocnemius': 'Gastrocnemio medial', soleus: 'Sóleo', plantaris: 'Plantar delgado', popliteus: 'Poplíteo', 'calcaneal tendon': 'Tendón de Aquiles', 'tibialis anterior': 'Tibial anterior', 'tibialis posterior': 'Tibial posterior', 'fibularis longus': 'Peroneo largo', 'fibularis brevis': 'Peroneo corto', 'fibularis tertius': 'Tercer peroneo', 'extensor digitorum longus': 'Extensor largo de los dedos', 'extensor hallucis longus': 'Extensor largo del dedo gordo', 'extensor hallucis brevis': 'Extensor corto del dedo gordo', 'flexor digitorum longus': 'Flexor largo de los dedos', 'flexor hallucis longus': 'Flexor largo del dedo gordo', 'flexor digitorum brevis': 'Flexor corto de los dedos del pie', 'abductor hallucis': 'Abductor del dedo gordo', 'abductor digiti minimi of foot': 'Abductor del quinto dedo del pie', 'flexor accessorius': 'Cuadrado plantar',
  sternocleidomastoid: 'Esternocleidomastoideo', platysma: 'Platisma', 'scalenus anterior': 'Escaleno anterior', 'scalenus medius': 'Escaleno medio', 'scalenus posterior': 'Escaleno posterior', digastric: 'Digástrico', mylohyoid: 'Milohioideo', geniohyoid: 'Genihioideo', stylohyoid: 'Estilohioideo', omohyoid: 'Omohioideo', sternohyoid: 'Esternohioideo', sternothyroid: 'Esternotiroideo', thyrohyoid: 'Tirohioideo', genioglossus: 'Geniogloso', hyoglossus: 'Hiogloso', 'longus capitis': 'Largo de la cabeza',
  'splenius capitis': 'Esplenio de la cabeza', 'splenius cervicis': 'Esplenio del cuello', 'semispinalis capitis': 'Semiespinoso de la cabeza', 'semispinalis cervicis': 'Semiespinoso del cuello', 'semispinalis thoracis': 'Semiespinoso del tórax', 'longissimus capitis': 'Longísimo de la cabeza', 'longissimus cervicis': 'Longísimo del cuello', 'longissimus thoracis': 'Longísimo del tórax', 'iliocostalis cervicis': 'Iliocostal del cuello', 'iliocostalis lumborum': 'Iliocostal lumbar', 'iliocostalis thoracis': 'Iliocostal del tórax', 'spinalis thoracis': 'Espinoso del tórax',
  'superior rectus': 'Recto superior del ojo', 'inferior rectus': 'Recto inferior del ojo', 'medial rectus': 'Recto medial del ojo', 'lateral rectus': 'Recto lateral del ojo', 'superior oblique': 'Oblicuo superior del ojo', 'inferior oblique': 'Oblicuo inferior del ojo', 'levator palpebrae superioris': 'Elevador del párpado superior',
  pubococcygeus: 'Pubococcígeo', puborectalis: 'Puborrectal', iliococcygeus: 'Iliococcígeo', coccygeus: 'Coccígeo',
};

const VISCERAS = {
  tongue: 'Lengua', esophagus: 'Esófago', stomach: 'Estómago', duodenum: 'Duodeno', 'ascending colon': 'Colon ascendente', 'transverse colon': 'Colon transverso', 'descending colon': 'Colon descendente', rectum: 'Recto', appendix: 'Apéndice', gallbladder: 'Vesícula biliar', 'common hepatic duct': 'Conducto hepático común', 'cystic duct': 'Conducto cístico', 'parenchyma of pancreas': 'Páncreas', 'submandibular gland': 'Glándula submandibular', 'sublingual gland': 'Glándula sublingual',
  trachea: 'Tráquea', epiglottis: 'Epiglotis', 'main bronchus proper': 'Bronquio principal', kidney: 'Riñón', ureter: 'Uréter', 'urinary bladder': 'Vejiga', 'adrenal gland': 'Glándula suprarrenal', 'pituitary gland': 'Hipófisis', spleen: 'Bazo', 'lobe of thymus': 'Timo', prostate: 'Próstata', testis: 'Testículo', epididymis: 'Epidídimo', 'seminal vesicle': 'Vesícula seminal', 'deferent duct': 'Conducto deferente',
  'wall of ventricle': 'Ventrículo cardíaco', 'wall of atrium': 'Aurícula',
};
const YEYUNO_ILEON = [[/ jejunum$/, 'Yeyuno'], [/ ileum$/, 'Íleon']];

const NERVIOSO = { cerebellum: 'Cerebelo', midbrain: 'Mesencéfalo', pons: 'Protuberancia', 'medulla oblongata': 'Bulbo raquídeo', 'optic nerve': 'Nervio óptico', 'optic chiasm': 'Quiasma óptico', 'optic tract': 'Cintilla óptica', 'white matter of cerebral hemisphere': 'Cerebro', 'ophthalmic nerve': 'Nervio oftálmico (V1)', 'trochlear nerve': 'Nervio troclear (IV)' };

function hueso(n) {
  if (HUESOS[n]) return HUESOS[n];
  let m = /^(proximal|middle|distal) phalanx of (.+)$/.exec(n);
  if (m && DEDO[m[2]]) return `Falange ${FALANGE[m[1]]} ${DEDO[m[2]]}`;
  m = /^(\w+) (cervical|thoracic|lumbar) vertebra$/.exec(n);
  if (m) return `Vértebra ${REGION[m[2]]}${ORDINAL[m[1]]}`;
  m = /^(\w+) (rib|costal cartilage|metacarpal bone|metatarsal bone)$/.exec(n);
  if (m && ORDINAL[m[1]]) return m[2] === 'rib' ? `${FEM[ORDINAL[m[1]]]} costilla` : `${MASC[ORDINAL[m[1]]]} ${{ 'costal cartilage': 'cartílago costal', 'metacarpal bone': 'metacarpiano', 'metatarsal bone': 'metatarsiano' }[m[2]]}`;
  if (/^intervertebral disk/.test(n)) return 'Discos intervertebrales';
  m = /^(upper|lower) (.+) tooth$/.exec(n);
  if (m && DIENTE[m[2]]) return `${DIENTE[m[2]]} ${m[1] === 'upper' ? 'superior' : 'inferior'}`;
  return undefined;
}

export const CAPAS = ['huesos', 'musculos', 'visceras', 'arterias', 'venas', 'nervioso'];

/** @returns {{ capa: string, nombre: string, lado: '' | 'izq.' | 'dcho.' } | undefined} */
export function clasificar({ name, system }) {
  const lado = /\bleft\b/i.test(name) ? 'izq.' : /\bright\b/i.test(name) ? 'dcho.' : '';
  const n = name.toLowerCase().replace(/\b(left|right)\b ?/g, '').replace(/\s+/g, ' ').trim();
  const en = (capa, nombre) => nombre && { capa, nombre, lado };
  if (system === 'arterial') return { capa: 'arterias', nombre: ARTERIAS[n] ?? 'Ramas arteriales', lado: ARTERIAS[n] ? lado : '' };
  if (system === 'venous') return /^hepatovenous segment/.test(n) ? { capa: 'visceras', nombre: 'Hígado', lado: '' } : { capa: 'venas', nombre: VENAS[n] ?? 'Ramas venosas', lado: VENAS[n] ? lado : '' };
  if (system === 'nervous' && /gyrus|lobe$|lobule|^insula$/.test(n)) return { capa: 'nervioso', nombre: 'Cerebro', lado };
  if (/bronchial tree$|^main bronchus$/.test(n)) return { capa: 'visceras', nombre: 'Árbol bronquial', lado };
  const visc = VISCERAS[n] ?? YEYUNO_ILEON.find(([r]) => r.test(n))?.[1];
  return en('huesos', hueso(n)) ?? en('musculos', MUSCULOS[n]) ?? en('visceras', visc) ?? en('nervioso', NERVIOSO[n])
    ?? (system === 'muscular' ? { capa: 'musculos', nombre: 'Otros músculos profundos', lado: '' } : undefined);
}

const ARTERIAS = {
  'ascending aorta': 'Aorta ascendente', 'arch of aorta': 'Cayado aórtico', 'descending thoracic aorta': 'Aorta torácica', 'descending aorta': 'Aorta descendente', 'abdominal aorta': 'Aorta abdominal', 'brachiocephalic artery': 'Tronco braquiocefálico', 'common carotid artery': 'Carótida común', 'internal carotid artery': 'Carótida interna', 'external carotid artery': 'Carótida externa', 'subclavian artery': 'Arteria subclavia', 'axillary artery': 'Arteria axilar', 'brachial artery': 'Arteria braquial', 'radial artery': 'Arteria radial', 'ulnar artery': 'Arteria cubital', 'vertebral artery': 'Arteria vertebral', 'basilar artery': 'Arteria basilar', 'celiac trunk': 'Tronco celíaco', 'superior mesenteric artery': 'Arteria mesentérica superior', 'inferior mesenteric artery': 'Arteria mesentérica inferior', 'renal artery': 'Arteria renal', 'splenic artery': 'Arteria esplénica', 'common iliac artery': 'Ilíaca común', 'external iliac artery': 'Ilíaca externa', 'internal iliac artery': 'Ilíaca interna', 'femoral artery': 'Arteria femoral', 'deep femoral artery': 'Femoral profunda', 'popliteal artery': 'Arteria poplítea', 'anterior tibial artery': 'Tibial anterior (arteria)', 'posterior tibial artery': 'Tibial posterior (arteria)', 'dorsalis pedis artery': 'Arteria pedia', 'pulmonary artery': 'Arteria pulmonar', 'pulmonary trunk': 'Tronco pulmonar',
};
const VENAS = {
  'superior vena cava': 'Vena cava superior', 'inferior vena cava': 'Vena cava inferior', 'azygos vein': 'Vena ácigos', 'hemiazygos vein': 'Vena hemiácigos', 'internal jugular vein': 'Yugular interna', 'external jugular vein': 'Yugular externa', 'subclavian vein': 'Vena subclavia', 'brachiocephalic vein': 'Tronco venoso braquiocefálico', 'axillary vein': 'Vena axilar', 'cephalic vein': 'Vena cefálica', 'basilic vein': 'Vena basílica', 'hepatic portal vein': 'Vena porta', 'superior mesenteric vein': 'Vena mesentérica superior', 'inferior mesenteric vein': 'Vena mesentérica inferior', 'splenic vein': 'Vena esplénica', 'renal vein': 'Vena renal', 'common iliac vein': 'Vena ilíaca común', 'external iliac vein': 'Vena ilíaca externa', 'internal iliac vein': 'Vena ilíaca interna', 'femoral vein': 'Vena femoral', 'popliteal vein': 'Vena poplítea', 'great saphenous vein': 'Safena mayor', 'small saphenous vein': 'Safena menor',
};
