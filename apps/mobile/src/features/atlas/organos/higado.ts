import type { Organo } from '../types';

export const higado: Organo = {
  id: 'higado', nombre: 'Hígado', sistema: 'Digestivo y Cirugía', gancho: 'Ocho segmentos que se operan por separado',
  vista: { az: 0, el: 6 }, corte: { normal: [0, 0, -1], desde: 0.65, hasta: -0.2 },
  asignaturas: ['Digestivo', 'Cirugía General', 'Anatomía', 'Radiología', 'Anatomía Patológica', 'Oncología', 'Infecciosas', 'Fisiología'],
  busca: /hep[aá]t|hígado|cirros|\bporta\b|hipertensión portal|budd|colecist|biliar|suprahepátic/i,
  estructuras: [
    { id: 'segmento_1', nombre: 'Segmento I (caudado)', color: '#e8c13a', tejido: 'viscera', nota: 'Drena directamente a la cava. En el Budd-Chiari se libra de la congestión y se hipertrofia.', pista: 'Se hipertrofia en el síndrome de Budd-Chiari', dir: [0.05, 0.15, -1.1], busca: /caudado|budd/i },
    { id: 'segmento_2', nombre: 'Segmento II', color: '#e09a4f', tejido: 'viscera', nota: 'Lateral izquierdo superior.', pista: 'Lateral izquierdo, el de arriba', dir: [0.95, 0.35, 0] },
    { id: 'segmento_3', nombre: 'Segmento III', color: '#c9743a', tejido: 'viscera', nota: 'Lateral izquierdo inferior. II y III juntos son la seccionectomía lateral izquierda.', pista: 'Lateral izquierdo, el de abajo', dir: [0.95, -0.3, 0.3] },
    { id: 'segmento_4', nombre: 'Segmento IV', color: '#dcb98a', tejido: 'viscera', nota: 'Entre el ligamento falciforme y la línea de Cantlie. Es hígado izquierdo aunque caiga a la derecha del ligamento.', pista: 'Entre el falciforme y la vesícula: izquierdo aunque no lo parezca', dir: [0.15, 0.1, 1] },
    { id: 'segmento_5', nombre: 'Segmento V', color: '#b04a3a', tejido: 'viscera', ancla: [0.2, -0.3, 1], nota: 'Anterior derecho inferior, vecino de la vesícula.', pista: 'Anterior derecho, el de abajo', dir: [-0.6, -0.55, 0.65] },
    { id: 'segmento_6', nombre: 'Segmento VI', color: '#8a3350', tejido: 'viscera', ancla: [-1, -0.6, -0.5], nota: 'Posterior derecho inferior, junto al riñón: aquí está el espacio de Morison.', pista: 'Posterior e inferior, junto al riñón derecho', dir: [-0.8, -0.55, -0.6], busca: /morison/i },
    { id: 'segmento_7', nombre: 'Segmento VII', color: '#6d4a86', tejido: 'viscera', ancla: [-1, 0.2, -0.6], nota: 'Posterior derecho superior, bajo el diafragma.', pista: 'Posterior derecho, el de arriba', dir: [-0.8, 0.5, -0.6] },
    { id: 'segmento_8', nombre: 'Segmento VIII', color: '#cf6f73', tejido: 'viscera', ancla: [0.2, 0.7, 1], nota: 'Anterior derecho superior, la cúpula hepática.', pista: 'La cúpula: anterior derecho superior', dir: [-0.5, 0.75, 0.45] },
    { id: 'ligamento_falciforme', nombre: 'Ligamento falciforme', color: '#efe0c8', tejido: 'conjuntivo', nota: 'Separa a la vista los lóbulos, pero no es la división quirúrgica.', dir: [0.15, 0.2, 1.5] },
    { id: 'ligamento_redondo', nombre: 'Ligamento redondo', color: '#f4e8d2', tejido: 'conjuntivo', nota: 'Resto de la vena umbilical. Se recanaliza en la hipertensión portal: cabeza de medusa.', pista: 'Resto de la vena umbilical', dir: [0.15, -0.2, 1.5], busca: /umbilical|medusa/i },
    { id: 'vena_porta', nombre: 'Vena porta', color: '#5a7fd0', tejido: 'vena', nota: 'Aporta en torno al 75 % del flujo hepático. Se forma detrás del cuello del páncreas.', pista: 'Aporta tres cuartas partes del flujo del hígado', dir: [0, -0.1, 0], busca: /\bporta\b|hipertensión portal/i },
    { id: 'arteria_hepatica', nombre: 'Arteria hepática', color: '#ff5a44', tejido: 'arteria', nota: 'Aporta en torno al 25 % del flujo, pero la mitad del oxígeno. Alimenta los hepatocarcinomas.', pista: 'Alimenta el hepatocarcinoma: por eso se emboliza', dir: [0, -0.1, 0.1], busca: /arteria hepática|hepatocarcinoma|quimioemboliza/i },
    { id: 'venas_suprahepaticas', nombre: 'Venas suprahepáticas', color: '#8fb0ea', tejido: 'vena', nota: 'Tres venas que drenan a la cava y separan los sectores. Su trombosis es el Budd-Chiari.', pista: 'Su trombosis es el síndrome de Budd-Chiari', dir: [0, 0.25, 0], busca: /suprahepática|budd/i },
    { id: 'vena_cava_inferior', nombre: 'Vena cava inferior', color: '#46649f', tejido: 'vena', nota: 'Pasa pegada por detrás, en contacto con el caudado.', dir: [0, 0, -0.5], busca: /cava inferior/i },
  ],
  leccion: [
    { titulo: 'Lo que se ve engaña', texto: 'El ligamento falciforme parece partir el hígado en dos. Para el cirujano la frontera es otra: la línea de Cantlie, de la vesícula a la cava.', resaltar: ['ligamento_falciforme', 'ligamento_redondo'], resto: 'normal', vista: { az: 0, el: 8 } },
    { titulo: 'Ocho piezas', texto: 'Couinaud lo dividió en ocho segmentos. Cada uno tiene su rama de porta, su arteria y su vía biliar, así que puede quitarse sin sacrificar al vecino.', separar: 0.5, vista: { az: 0, el: 8 } },
    { titulo: 'Contar sin perderse', texto: 'De frente, en el sentido de las agujas del reloj: II y III a la izquierda del paciente, IV en medio, V y VI abajo, VII y VIII arriba. El I queda detrás.', perla: 'Hepatectomía derecha: V, VI, VII y VIII. Izquierda: II, III y IV.', resaltar: ['segmento_5', 'segmento_6', 'segmento_7', 'segmento_8'], separar: 0.3, vista: { az: -48, el: 10 } },
    { titulo: 'El caudado va por libre', texto: 'El segmento I drena directamente en la cava, sin pasar por las suprahepáticas.', perla: 'Suprahepáticas trombosadas y caudado grande: Budd-Chiari.', resaltar: ['segmento_1', 'vena_cava_inferior'], vista: { az: 180, el: 12 } },
    { titulo: 'Doble entrada', texto: 'La porta trae el 75 % de la sangre; la arteria, el 25 % pero la mitad del oxígeno. En el pedículo la porta va detrás, y arteria y vía biliar delante.', perla: 'Clampar el pedículo (maniobra de Pringle) detiene porta y arteria. Si sigue sangrando, busca en cava o suprahepáticas.', resaltar: ['vena_porta', 'arteria_hepatica'], ocultar: [], vista: { az: 8, el: 0, foco: ['vena_porta', 'arteria_hepatica'], zoom: 0.8 } },
    { titulo: 'Una sola salida', texto: 'Tres venas suprahepáticas llevan la sangre a la cava, justo bajo el diafragma. Entre ellas corren los límites de los sectores.', resaltar: ['venas_suprahepaticas', 'vena_cava_inferior'], vista: { az: 10, el: 30, foco: ['venas_suprahepaticas', 'vena_cava_inferior'], zoom: 0.85 }, rutas: [{ color: '#a9c4ff', puntos: [{ tramo: 'vena_porta', sentido: 'sube' }, { tramo: 'venas_suprahepaticas', sentido: 'sube' }] }] },
  ],
};
