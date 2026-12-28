---
name: make-deck
description: Make an exam practice deck (quiz and spoken questions) from lecture notes, a textbook chapter or a list of exam questions, and check it. Use when the user asks for a test, quiz, flash cards or exam questions from their study material.
---

# Make an exam practice deck

The result is one `.txt` file that opens in Exam Rehearsal. Run the commands from the root of the exam-rehearsal repository.

1. Read all of the user's material. Ask only if there is none, or if it is unclear which part the exam covers.
2. Run `node bin/exam-rehearsal.mjs prompt`. It prints the format and the rules for good questions. Follow them, except "answer with one code block": that part is for a chat, you write a file.
3. Write the deck to a `.txt` file next to the material, or where the user asked. Name it after the subject: `water-cycle.txt`.
   - The user says how many questions to make. If not: about one quiz question per idea worth remembering, and one spoken question per large topic.
   - If the user has a list of real exam questions, keep their wording and order. Do not correct them silently.
   - If an official answer key exists, it wins. If the material says otherwise, keep the key and mark the other option with `-?` and the reason.
   - Without a key, find the answer in the material. If it is not there, leave the question out and list it for the user.
   - If the material contradicts itself and there is no key, mark the better supported option as correct and the other with `-?`, and ask the user which one the examiner expects.
4. Run `node bin/exam-rehearsal.mjs check <file>` and fix every problem until it says "ok".
5. Read each question once more against the material: is the marked option really the correct one, and can no other option be defended?
6. Tell the user the number of questions, which parts of the material have none, which answers are disputed, and which you were unsure about. Then tell them how to use it: `npm start`, open http://localhost:4173, press "Make a deck", then "Open a file".

Do not put the deck into the `decks` folder of the repository: it is public, and study material usually belongs to someone else.
