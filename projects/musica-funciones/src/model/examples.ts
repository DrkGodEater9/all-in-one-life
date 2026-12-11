import { createProject, createVoice } from './defaults';
import type { Project, Voice } from './types';

/** Plantilla de voz: una fórmula lista para probar con la configuración que la hace sonar bien. */
export interface VoiceTemplate {
  title: string;
  description: string;
  voice: Partial<Voice>;
}

export const VOICE_TEMPLATES: readonly VoiceTemplate[] = [
  {
    title: 'Ola senoidal',
    description: 'Sube y baja suavemente cada 2 compases: un arpegio "ola".',
    voice: { name: 'Ola', expression: 'sin(2*pi*t/8)', instrument: 'epiano' },
  },
  {
    title: 'Triángulo',
    description: 'Sube y baja en línea recta cada 4 pulsos: arpegio clásico.',
    voice: { name: 'Triángulo', expression: 'abs((t mod 4) - 2)', instrument: 'pluck' },
  },
  {
    title: 'Diente de sierra',
    description: 'Escala que sube y vuelve a empezar cada 2 compases.',
    voice: { name: 'Sierra', expression: 't mod 8', instrument: 'chip', stepsPerBeat: 2 },
  },
  {
    title: 'Escalones',
    description: 'Notas largas que suben de a una (floor = mantener el valor un pulso).',
    voice: { name: 'Escalones', expression: 'floor(t) mod 5', instrument: 'pad', tie: true },
  },
  {
    title: 'Ciclo de terceras',
    description: 'Modo directo: el valor es el grado. Recorre la escala saltando de 3 en 3.',
    voice: {
      name: 'Terceras',
      expression: '(3*n) mod 7',
      rangeMode: 'direct',
      instrument: 'bell',
      stepsPerBeat: 2,
    },
  },
  {
    title: 'Casi periódica',
    description: 'Dos ondas que no encajan: un patrón que tarda mucho en repetirse.',
    voice: { name: 'Dos ondas', expression: 'sin(t) + sin(1.5*t)', instrument: 'lead' },
  },
  {
    title: 'Tramo que se abre',
    description: 'Tramo [0, 4) en loop: la amplitud crece en cada vuelta (usa i).',
    voice: {
      name: 'Se abre',
      expression: 'sin(2*pi*x/4) * (1 + i)',
      domain: 'segment',
      segmentEnd: 4,
      repeats: 4,
      instrument: 'epiano',
    },
  },
  {
    title: 'Parábola en loop',
    description: 'x^2 en [0, 4): empieza lento y acelera hacia agudos; reinicia cada 4 pulsos.',
    voice: {
      name: 'Parábola',
      expression: 'x^2',
      domain: 'segment',
      segmentEnd: 4,
      instrument: 'chip',
    },
  },
  {
    title: 'Fibonacci mod 7',
    description: 'Secuencia de Fibonacci módulo 7 en modo directo (ciclo de Pisano de 16).',
    voice: {
      name: 'Fibonacci',
      expression: 'fib(n) mod 7',
      rangeMode: 'direct',
      stepsPerBeat: 2,
      instrument: 'bell',
    },
  },
  {
    title: 'Ruido suave',
    description: 'Improvisación "humana" reproducible: cambia la semilla para otra melodía.',
    voice: { name: 'Ruido', expression: 'noise(t/2, 7)', instrument: 'lead', period: null },
  },
  {
    title: 'Parámetro a',
    description: 'Cualquier símbolo libre crea un deslizador: mueve a mientras suena.',
    voice: {
      name: 'Con parámetro',
      expression: 'sin(2*pi*t/8) + a*sin(2*pi*t)',
      params: { a: { value: 0.5, min: 0, max: 2 } },
      instrument: 'epiano',
    },
  },
  {
    title: 'Bajo en grados',
    description: 'Directo: grados 0, 3, 4, 0 por compás (I - IV - V - I).',
    voice: {
      name: 'Bajo',
      expression:
        'floor(t/4) mod 4 == 0 ? 0 : (floor(t/4) mod 4 == 1 ? 3 : (floor(t/4) mod 4 == 2 ? 4 : 0))',
      rangeMode: 'direct',
      instrument: 'bass',
      octave: -2,
      stepsPerBeat: 1,
    },
  },
  {
    title: 'Acordes I-IV-V-I',
    description: 'Rol acordes: cada valor es el grado de una tríada.',
    voice: {
      name: 'Acordes',
      expression: 'floor(t/4) mod 4 == 1 ? 3 : (floor(t/4) mod 4 == 2 ? 4 : 0)',
      role: 'chords',
      rangeMode: 'direct',
      instrument: 'pad',
      octave: -1,
      stepsPerBeat: 1,
      volume: 0.5,
    },
  },
  {
    title: 'Bombo en negras',
    description: 'n mod 4 == 0: un golpe en cada pulso (four-on-the-floor).',
    voice: {
      name: 'Bombo',
      expression: 'n mod 4 == 0',
      role: 'rhythm',
      rhythmRule: 'boolean',
      instrument: 'kick',
    },
  },
  {
    title: 'Tresillo euclidiano',
    description: 'E(3, 8): reparte 3 golpes en 8 pasos lo más uniforme posible.',
    voice: {
      name: 'Tresillo',
      expression: 'euclid(n, 3, 8)',
      role: 'rhythm',
      rhythmRule: 'boolean',
      instrument: 'clap',
      stepsPerBeat: 2,
    },
  },
  {
    title: 'Polirritmia 3:4',
    description: 'Golpe cuando n es múltiplo de 3 o de 4, en una sola voz.',
    voice: {
      name: '3 contra 4',
      expression: '(n mod 3 == 0) or (n mod 4 == 0)',
      role: 'rhythm',
      rhythmRule: 'boolean',
      instrument: 'hihat',
    },
  },
  {
    title: 'Umbral',
    description: 'Golpes mientras sin(2*pi*t) está por encima de 0.5.',
    voice: {
      name: 'Umbral',
      expression: 'sin(2*pi*t)',
      role: 'rhythm',
      rhythmRule: 'threshold',
      threshold: 0.5,
      instrument: 'hihat',
    },
  },
  {
    title: 'Lluvia probabilística',
    description: 'Probabilidad de golpe = tri(t/8): densidad que crece y decrece.',
    voice: {
      name: 'Lluvia',
      expression: 'tri(t/8)',
      role: 'rhythm',
      rhythmRule: 'probability',
      instrument: 'hihat',
      seed: 3,
    },
  },
  {
    title: 'Cruce por cero',
    description: 'Un golpe por ciclo: el periodo de la función (3 pulsos) es el ritmo.',
    voice: {
      name: 'Cruces',
      expression: 'sin(2*pi*t/3)',
      role: 'rhythm',
      rhythmRule: 'zeroCross',
      instrument: 'snare',
    },
  },
];

export const voiceFromTemplate = (template: VoiceTemplate): Voice => createVoice(template.voice);

/** Composiciones completas de ejemplo. */
export interface ProjectTemplate {
  title: string;
  description: string;
  build: () => Project;
}

export const PROJECT_TEMPLATES: readonly ProjectTemplate[] = [
  {
    title: 'Ola pentatónica',
    description: 'Melodía senoidal, bajo en grados, bombo, caja y hi-hat.',
    build: () =>
      createProject({
        name: 'Ola pentatónica',
        bpm: 100,
        scale: 'pentatonic_minor',
        root: 9,
        voices: [
          createVoice({
            name: 'Melodía',
            expression: 'sin(2*pi*t/8) + 0.4*sin(2*pi*t/3)',
            instrument: 'epiano',
            degreeMax: 10,
          }),
          createVoice({
            name: 'Bajo',
            expression: 'floor(t/4) mod 4 == 1 ? 3 : (floor(t/4) mod 4 == 2 ? 4 : 0)',
            rangeMode: 'direct',
            instrument: 'bass',
            octave: -2,
            stepsPerBeat: 2,
            tie: false,
          }),
          createVoice({
            name: 'Bombo',
            expression: 'n mod 4 == 0',
            role: 'rhythm',
            instrument: 'kick',
          }),
          createVoice({
            name: 'Caja',
            expression: 'n mod 8 == 4',
            role: 'rhythm',
            instrument: 'snare',
            volume: 0.6,
          }),
          createVoice({
            name: 'Hi-hat',
            expression: 'n mod 2 == 0',
            role: 'rhythm',
            instrument: 'hihat',
            volume: 0.4,
          }),
        ],
      }),
  },
  {
    title: 'Polirritmia 3:4',
    description: 'Dos voces con periodos 3 y 4: el conjunto se repite cada 12 pulsos.',
    build: () =>
      createProject({
        name: 'Polirritmia 3:4',
        bpm: 96,
        scale: 'dorian',
        root: 2,
        voices: [
          createVoice({
            name: 'Periodo 3',
            expression: 'tri(t/3)',
            instrument: 'bell',
            stepsPerBeat: 2,
          }),
          createVoice({
            name: 'Periodo 4',
            expression: 'saw(t/4)',
            instrument: 'pluck',
            octave: -1,
            stepsPerBeat: 2,
          }),
          createVoice({
            name: 'Golpe cada 3',
            expression: 'n mod 3 == 0',
            role: 'rhythm',
            instrument: 'clap',
            stepsPerBeat: 1,
          }),
          createVoice({
            name: 'Golpe cada 4',
            expression: 'n mod 4 == 0',
            role: 'rhythm',
            instrument: 'kick',
            stepsPerBeat: 1,
          }),
        ],
      }),
  },
  {
    title: 'Escalera que se abre',
    description: 'Tramo en loop con i: la melodía se abre en cada vuelta, sobre acordes.',
    build: () =>
      createProject({
        name: 'Escalera que se abre',
        bpm: 120,
        scale: 'major',
        root: 0,
        voices: [
          createVoice({
            name: 'Escalera',
            expression: 'sin(2*pi*x/4) * (1 + i)',
            domain: 'segment',
            segmentEnd: 4,
            repeats: null,
            rangeMode: 'manual',
            yMin: -4,
            yMax: 4,
            degreeMin: 0,
            degreeMax: 14,
            instrument: 'lead',
            tie: false,
          }),
          createVoice({
            name: 'Acordes',
            expression: 'floor(t/4) mod 4 == 1 ? 3 : (floor(t/4) mod 4 == 2 ? 4 : 0)',
            role: 'chords',
            rangeMode: 'direct',
            instrument: 'pad',
            octave: -1,
            stepsPerBeat: 1,
            volume: 0.45,
          }),
          createVoice({
            name: 'Tresillo',
            expression: 'euclid(n, 3, 8)',
            role: 'rhythm',
            instrument: 'kick',
            stepsPerBeat: 2,
          }),
          createVoice({
            name: 'Hi-hat',
            expression: 'tri(t/8)',
            role: 'rhythm',
            rhythmRule: 'probability',
            instrument: 'hihat',
            volume: 0.35,
          }),
        ],
      }),
  },
  {
    title: 'Caos suave',
    description: 'Ruido con semilla en frigia: improvisación reproducible.',
    build: () =>
      createProject({
        name: 'Caos suave',
        bpm: 84,
        scale: 'phrygian',
        root: 4,
        voices: [
          createVoice({
            name: 'Ruido',
            expression: 'noise(t/2, s)',
            params: { s: { value: 7, min: 0, max: 50 } },
            instrument: 'bell',
            stepsPerBeat: 2,
          }),
          createVoice({
            name: 'Pedal',
            expression: '0',
            rangeMode: 'direct',
            instrument: 'pad',
            octave: -2,
            stepsPerBeat: 1,
            volume: 0.4,
          }),
          createVoice({
            name: 'Golpes',
            expression: 'noise(t, 3)',
            role: 'rhythm',
            rhythmRule: 'threshold',
            threshold: 0.3,
            instrument: 'snare',
            volume: 0.5,
          }),
        ],
      }),
  },
];
