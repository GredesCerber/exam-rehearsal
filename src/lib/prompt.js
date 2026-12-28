// The instruction for any AI chat. The "Make a deck" page and `exam-rehearsal prompt` give out the same text.

export const EXAMPLE = `# Biology 101
about: Cells and genetics
language: en-US

? Where does a cell make most of its ATP?
- In the nucleus
+ In the mitochondria
-! In the ribosomes | Ribosomes make proteins.
! Cellular respiration takes place there.

?? What does the cell membrane do?
* Controls what goes in and out | in and out, controls, barrier
* Is made of two layers of lipids | lipid, two layers, bilayer
= The membrane is a barrier made of two layers of lipids. It controls what goes in and out of the cell.
`;

export const PROMPT = `Make an exam practice deck from the study material I give you.

Rules:
- Use only the material. If it does not answer something, leave the question out. Do not invent facts, names or numbers.
- Cover every section of the material: about one quiz question per idea worth remembering, one spoken question per large topic. Ask about understanding, not about the wording of a sentence.
- Quiz questions: 4 options, one correct. Wrong options must be believable and about as long as the correct one. Add a short explanation.
- Spoken questions: 3 to 5 key points. For each point give 2 to 5 keywords a student would really say; the beginning of a word is enough ("retriev").
- If the material contradicts itself or common textbooks, do not hide it: mark the other option with "-?" and say why.
- Write in the language of the material and set "language:" to match.
- Answer with one code block in the format below and nothing else.

Format: one mark at the start of every line.
# title of the deck
about: one line about it
language: en-US
? quiz question
+ correct option (exactly one)
- wrong option
-? option that could also be right | reason
-! popular but wrong option | reason
! explanation
?? spoken question
* key point | keyword, keyword
= sample answer, on one line

Example:
\`\`\`
${EXAMPLE}\`\`\`

My material:
`;
