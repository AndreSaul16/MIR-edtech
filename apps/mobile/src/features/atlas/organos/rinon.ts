import type { Organo } from '../types';

export const rinon: Organo = {
  id: 'rinon', nombre: 'Riñón', sistema: 'Nefrología y Urología', gancho: 'Del filtrado a la orina, capa por capa',
  vista: { az: -10, el: 8 }, corte: { normal: [-0.45, 0, -0.9], desde: 0.65, hasta: -0.02 },
  asignaturas: ['Nefrología', 'Urología', 'Anatomía', 'Fisiología', 'Radiología', 'Anatomía Patológica', 'Oncología', 'Vascular'],
  busca: /\brenal|riñ|glom[eé]rul|nefr[ií]t|nefro|túbul|tubular|pielo|ureter|uréter|hidronefrosis/i,
  estructuras: [
    { id: 'capsula', nombre: 'Cápsula renal', color: '#cfa38f', tejido: 'conjuntivo', holgura: 1.02, nota: 'Envoltura fibrosa y poco distensible: su tensión explica el dolor lumbar de la pielonefritis.', dir: [0.2, 0, -1.7] },
    { id: 'corteza', nombre: 'Corteza', color: '#a8483f', tejido: 'viscera', ancla: [0.6, -0.8, 0], nota: 'Contiene todos los glomérulos y recibe cerca del 90 % del flujo renal.', pista: 'Aquí están todos los glomérulos', dir: [0.1, 0, -0.95], busca: /corteza renal|glomerulonefritis|glomérulo|semilunas|nefropatía (por |de )?IgA|podocit/i },
    { id: 'columnas_renales', nombre: 'Columnas renales', color: '#b9605a', tejido: 'viscera', ancla: [-0.4, 0.8, 0], nota: 'Corteza que se cuela entre las pirámides (columnas de Bertin). En una imagen pueden simular un tumor.', pista: 'Corteza que se mete entre las pirámides', dir: [0, 0, -0.35] },
    { id: 'piramides', nombre: 'Pirámides (médula)', color: '#8a2f3a', tejido: 'viscera', nota: 'Asas de Henle y túbulos colectores. Trabaja casi en hipoxia: es lo primero que sufre en la isquemia.', pista: 'Zona casi hipóxica, la más sensible a la isquemia', dir: [0, 0, 0.35], busca: /médula renal|necrosis tubular/i },
    { id: 'papilas', nombre: 'Papilas', color: '#e7a08b', tejido: 'viscera', nota: 'Punta de cada pirámide. Se necrosan en la diabetes, el abuso de analgésicos y la drepanocitosis.', pista: 'Se necrosan por diabetes, analgésicos o drepanocitosis', dir: [0, 0, 0.75], busca: /necrosis papilar|papila renal/i },
    { id: 'calices', nombre: 'Cálices', color: '#ecc46c', tejido: 'conjuntivo', nota: 'Los menores recogen la orina de cada papila y se unen en cálices mayores.', dir: [-0.1, 0, 1.05], busca: /cáli[xc]/i },
    { id: 'pelvis_renal', nombre: 'Pelvis renal', color: '#f0b94e', tejido: 'conjuntivo', nota: 'Embudo que lleva la orina al uréter. Es lo más posterior del hilio.', pista: 'Lo más posterior del hilio renal', dir: [-0.45, 0, 1.15], busca: /pelvis renal|pieloureteral/i },
    { id: 'ureter', nombre: 'Uréter', color: '#e8a93a', tejido: 'conjuntivo', nota: 'Tres estrecheces donde se atascan los cálculos: unión pieloureteral, cruce con los vasos ilíacos y entrada en la vejiga.', pista: 'Tiene tres estrecheces donde se atascan los cálculos', dir: [-0.45, -0.2, 1.15], busca: /uréter|ureteral|cólico (renal|nefrítico)|litiasis/i },
    { id: 'arteria_renal', nombre: 'Arteria renal', color: '#e2412f', tejido: 'arteria', nota: 'Su estenosis activa el eje renina-angiotensina y da hipertensión secundaria.', pista: 'Su estenosis causa hipertensión renovascular', dir: [-0.75, 0.05, 1.3], busca: /arteria renal|renovascular/i },
    { id: 'vena_renal', nombre: 'Vena renal', color: '#4b7bc4', tejido: 'vena', nota: 'La izquierda es larga: pasa entre la aorta y la mesentérica superior, y recibe la gonadal izquierda.', pista: 'Lo más anterior del hilio renal', dir: [-0.75, 0.1, 1.8], busca: /vena renal|varicocele/i },
  ],
  leccion: [
    { titulo: 'Un riñón izquierdo', texto: 'Mide unos 11 cm y recibe, junto a su pareja, una quinta parte del gasto cardíaco. Lo que entra y sale lo hace por el hilio.', vista: { az: -25, el: 8 } },
    { titulo: 'Lo abrimos', texto: 'Por fuera, la corteza. Por dentro, las pirámides de la médula, separadas por columnas de corteza.', corte: 1, vista: { az: 22, el: 6, foco: ['corteza'] } },
    { titulo: 'La corteza filtra', texto: 'Todos los glomérulos están aquí. Una glomerulonefritis es, por tanto, una enfermedad de la corteza.', perla: 'Cilindros hemáticos y hematíes dismórficos señalan al glomérulo, no a la vía urinaria.', corte: 0.9, resaltar: ['corteza', 'columnas_renales'], vista: { az: 22, el: 6, foco: ['corteza'] } },
    { titulo: 'La médula concentra', texto: 'Las pirámides reciben poca sangre y trabajan mucho. Por eso en la hipotensión prolongada aparece la necrosis tubular aguda.', perla: 'Cilindros granulosos pardos y fracción de excreción de sodio por encima del 2 %: piensa en necrosis tubular.', resaltar: ['piramides'], vista: { az: 15, el: 8, foco: ['piramides'] } },
    { titulo: 'La papila gotea', texto: 'En la punta de cada pirámide la orina cae al cáliz. Una papila necrosada puede desprenderse y obstruir el uréter.', resaltar: ['papilas', 'calices'], vista: { az: 5, el: 10, foco: ['papilas', 'calices'] } },
    { titulo: 'El camino de la orina', texto: 'Cáliz, pelvis y uréter. Un cálculo se atasca donde el tubo se estrecha; la primera estrechez es la unión de la pelvis con el uréter.', resaltar: ['calices', 'pelvis_renal', 'ureter'], vista: { az: 5, el: 4 }, rutas: [{ color: '#ffe08a', puntos: ['calices', { tramo: 'ureter', sentido: 'baja' }] }] },
    { titulo: 'El hilio, de delante atrás', texto: 'Vena, arteria y pelvis: VAP. La vena renal izquierda es la larga, y recibe la vena gonadal de su lado.', perla: 'Un varicocele izquierdo de aparición brusca que no se vacía al tumbarse obliga a descartar un tumor renal.', resaltar: ['vena_renal', 'arteria_renal', 'pelvis_renal'], vista: { az: -62, el: 14, foco: ['vena_renal', 'arteria_renal', 'pelvis_renal'] } },
  ],
};
