# Kurdish and you

Four equal answers to how somebody lives with the language: "I speak and read Kurdish", "I understand Kurdish", "I speak
it, but don't read it" and "I'm just starting". They are not steps: whoever understands every word and answers in another
language is as much at home as a reader. So the four have the same size and place everywhere, never bars or a rank. The
answers are in `shared/src/kurdish-sign.ts`, their pictures in `shared/src/art/kurdish-signs.ts`.

## On the road

The road builder asks it in place of a level, and starts the road accordingly: speaking and reading with the test out of
the first chapters, understanding or speaking without reading with the letters, just starting with the first word. The
answer given there sets the road only and is shown to nobody.

## For friends

On their own profile "How's your Kurdish?" lets a member show one of the four; nothing is shown until they do, and "Don't show" takes it off.
Friends then read it in the member's own words on the profile, and at the start of a chat not begun yet, such as "Speak
Kurdish to me. I may answer in another language." In a chat with someone who understands Kurdish the message field says
"Write in Kurdish".

`users.kurdish_sign` holds it. The server sends it to the member and to friends alone (`social/service.ts`,
`chat/service.ts`); guests and children cannot set it, the data export holds it, and it goes with the account.
