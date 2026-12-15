// The Simulator Sickness Questionnaire (Kennedy et al., 1993), as in the author's study app
// (wukie5577-collab/vims-preadapt-webxr): English original items, footnotes and levels; the UQO Canadian French version
// (Bouchard et al., 2007; 2009) word for word; Chinese translated item by item from the English (no validated Chinese
// version was found). Scoring: N = 9.54 ΣN, O = 7.58 ΣO, D = 13.92 ΣD, TS = 3.74 (ΣN + ΣO + ΣD), items shared between
// subscales counted in each.
export const SSQ_ITEMS = [
  { en: 'General discomfort', zh: '全身不适', fr: 'Inconfort général', k: 'NO' },
  { en: 'Fatigue', zh: '疲劳', fr: 'Fatigue', k: 'O' },
  { en: 'Headache', zh: '头痛', fr: 'Mal de tête', k: 'O' },
  { en: 'Eyestrain', zh: '眼睛疲劳', fr: 'Fatigue des yeux', k: 'O' },
  { en: 'Difficulty focusing', zh: '眼睛难以对焦', fr: 'Difficulté à faire le focus', k: 'OD' },
  { en: 'Increased salivation', zh: '唾液增多', fr: 'Augmentation de la salivation', k: 'N' },
  { en: 'Sweating', zh: '出汗', fr: 'Transpiration', k: 'N' },
  { en: 'Nausea', zh: '恶心', fr: 'Nausées', k: 'ND' },
  { en: 'Difficulty concentrating', zh: '难以集中注意力', fr: 'Difficulté à se concentrer', k: 'NO' },
  { en: 'Fullness of head', zh: '头部胀满感', fr: 'Impression de lourdeur dans la tête', k: 'D' },
  { en: 'Blurred vision', zh: '视物模糊', fr: 'Vision embrouillée', k: 'OD' },
  { en: 'Dizzy (eyes open)', zh: '头晕（睁眼时）', fr: 'Étourdissement les yeux ouverts', k: 'D' },
  { en: 'Dizzy (eyes closed)', zh: '头晕（闭眼时）', fr: 'Étourdissement les yeux fermés', k: 'D' },
  { en: 'Vertigo*', zh: '眩晕*', fr: '*Vertiges', k: 'D' },
  { en: 'Stomach awareness**', zh: '胃部异样感**', fr: "**Conscience de l'estomac", k: 'N' },
  { en: 'Burping', zh: '打嗝', fr: 'Rots', k: 'N' },
];
export const SSQ_TEXT = {
  en: { name: 'English', title: 'Simulator Sickness Questionnaire (SSQ)', symptom: 'Symptom',
        levels: ['None', 'Slight', 'Moderate', 'Severe'],
        instr: 'Indicate how much each symptom below is affecting you right now.',
        notes: ['* Vertigo is experienced as loss of orientation with respect to vertical upright.',
                '** Stomach awareness is usually used to indicate a feeling of discomfort which is just short of nausea.'],
        source: 'Kennedy, R. S., Lane, N. E., Berbaum, K. S., & Lilienthal, M. G. (1993). International Journal of Aviation Psychology, 3(3), 203–220.',
        pre: 'Pre-exposure (before VR)', post: 'Post-exposure (after the session)', clear: 'Clear', answered: 'Answered', incomplete: 'incomplete' },
  zh: { name: '中文', title: '模拟器晕动症问卷（SSQ）', symptom: '症状',
        levels: ['无', '轻微', '中等', '严重'],
        instr: '请指出下列每种症状此刻对您的影响程度。',
        notes: ['* 眩晕：感到相对于竖直方向失去方位感。', '** 胃部异样感：通常指一种尚未达到恶心程度的胃部不适感。'],
        source: '译自 Kennedy et al. (1993) 英文原版。未找到经过验证的中文版，此为逐条直译。',
        pre: '前测（进入 VR 前）', post: '后测（session 结束后）', clear: '清空', answered: '已答', incomplete: '未填完' },
  fr: { name: 'Français', title: 'Questionnaire sur les cybermalaises (SSQ)', symptom: 'Symptôme',
        levels: ['Pas du tout', 'Un peu', 'Modérément', 'Sévèrement'],
        instr: 'Indiquez à quel point chaque symptôme ci-dessous vous affecte présentement.',
        notes: ["* Les vertiges sont vécus comme une perte de l'orientation par rapport à la position verticale.",
                "** L'expression « conscience de l'estomac » est habituellement utilisée pour désigner un sentiment d'inconfort sans nausée."],
        source: "Version française : Laboratoire de Cyberpsychologie de l'UQO (Bouchard, Robillard & Renaud, 2007; Bouchard, St-Jacques, Renaud & Wiederhold, 2009), adaptée de Kennedy et al. (1993).",
        pre: "Pré-exposition (avant la RV)", post: 'Post-exposition (après la session)', clear: 'Effacer', answered: 'Répondu', incomplete: 'incomplet' },
};

export const SSQ_SUB = {
  en: ['Nausea', 'Oculomotor', 'Disorientation', 'Total score'],
  zh: ['恶心', '眼动', '定向障碍', '总分'],
  fr: ['Nausée', 'Oculomoteur', 'Désorientation', 'Score total'],
};

/** Scores one questionnaire; `items` holds 16 ratings from 0 to 3, or null where unanswered. */
export function scoreSSQ(items) {
  let n = 0, o = 0, d = 0;
  items.forEach((v, i) => {
    const k = SSQ_ITEMS[i].k;
    v = v || 0;
    if (k.includes('N')) n += v;
    if (k.includes('O')) o += v;
    if (k.includes('D')) d += v;
  });
  const answered = items.filter((v) => v !== null && v !== undefined).length;
  return {
    answered, complete: answered === SSQ_ITEMS.length, N_raw: n, O_raw: o, D_raw: d,
    N: +(n * 9.54).toFixed(2), O: +(o * 7.58).toFixed(2), D: +(d * 13.92).toFixed(2), TS: +((n + o + d) * 3.74).toFixed(2),
  };
}

/** Column name for item i in the data files, always English. */
export const ssqColumn = (i) => `Q${i + 1}_${SSQ_ITEMS[i].en.replace(/\*/g, '').replace(/[^A-Za-z]+/g, '_').replace(/_+$/, '')}`;
