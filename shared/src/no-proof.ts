/**
 * "Nobody here has to prove they are Kurdish": whether an answer to somebody tells them they are not, or mocks how they
 * speak it, so the app can ask once before it is sent. It refuses nothing and nothing about it leaves the phone; hateful
 * words are the word filter's. Only plain phrases said to another person count, in the languages Hevalo is written in.
 */

const LETTERS: Readonly<Record<string, string>> = { ı: 'i', ß: 'ss', ø: 'o', œ: 'oe', ي: 'ی', ى: 'ی', ێ: 'ی', ك: 'ک', ة: 'ه', ە: 'ه', ۆ: 'و', ڕ: 'ر', ڵ: 'ل' };

/** Lower case with no accents, one Arabic-script letter for each sound, and one space for everything between words. */
function plain(text: string): string {
  const bare = text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[ıßøœيىێكةەۆڕڵ]/g, (c) => LETTERS[c]!);
  return ` ${bare.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
}

/** Each is matched between whole words, on `plain` text. */
const PHRASES: readonly RegExp[] = [
  // en
  / (you|u|ur|you re|youre|you are|u r) (not|no|never) (even )?(a |an )?(real |true |proper |actual )?kurd(ish)? /,
  / (you|u) (aren t|arent|ain t|aint) (even )?(a |an )?(real |true |proper |actual )?kurd(ish)? /,
  / (fake|plastic|so called|wannabe) kurds? /,
  / (your|ur) kurdish (is|s) (so |really |very |just )?(bad|terrible|awful|broken|trash|garbage|horrible|embarrassing|a joke) /,
  // ku
  / tu (qet )?(ne|nin) kurd ?i /,
  / tu kurde? (rast|rastin|rasti|rasteqin) nini /,
  / kurde? (derewin|sexte) /,
  / kurdi ?ya te (pir |gelek )?(xirab|nexwes|pis|sermi) /,
  // ckb
  / تو کورد نیت /,
  / کوردی? (راستهقینه|راست) نیت /,
  / کوردی ساخته /,
  / کوردیی?هکهت (زور )?(خراپه?|ناشیرینه?) /,
  // nl
  / (je|jij|u) (bent|ben) (geen|niet) (eens )?(een )?(echte? )?(koerd|koerdische?) /,
  / (nep|neppe) ?koerd(en)? /,
  / (je|jouw|uw) koerdisch is (zo |echt |heel |erg )?(slecht|vreselijk|belachelijk|gebroken|lachwekkend) /,
  // de
  / du bist (doch )?(gar )?kein(e)? (echter? |richtiger? |wahrer? )?kurd(e|in) /,
  / du bist (gar )?nicht (wirklich |mal )?kurdisch /,
  / (fake|mochtegern) ?kurd(e|in|en) /,
  / dein kurdisch ist (so |echt |sehr |ja )?(schlecht|schrecklich|peinlich|furchtbar|lacherlich) /,
  // es
  / (tu )?no eres (ni )?(un |una )?(verdader[oa] )?kurd[oa] /,
  / fals[oa] kurd[oa] /,
  / tu kurdo es (muy |tan )?(malo|horrible|terrible|ridiculo|penoso) /,
  // fr
  / (tu n es|t es|vous n etes) (meme )?pas (un |une |vraiment )?(vrai |vraie )?kurde /,
  / (faux|fausse) kurde /,
  / ton kurde est (tres |trop |vraiment )?(nul|mauvais|horrible|ridicule|affreux) /,
  // sv
  / du ar (ju )?(inte|ingen) (ens )?(en )?(riktig |akta |sann )?kurd(isk)? /,
  / (fejk|lats) ?kurd(er)? /,
  / din kurdiska ar (sa |jatte |riktigt |verkligen )?(dalig|hemsk|pinsam|usel|skrattretande) /,
  // tr
  / (sen )?(gercek |hakiki )?kurt (bile )?degilsin /,
  / (sahte|cakma) kurt /,
  / kurtcen (cok )?(kotu|berbat|bozuk|rezalet|komik) /,
  // ar
  / (انت|انتی) لست (حقا )?کردی(ا|ه)? /,
  / (انت|انتی) (مو|مش|موب) کردی(ه)? /,
  / کردی(ه)? مزیفه? /,
  / کردیتک (سییه|ضعیفه|مضحکه|رکیکه) /,
  // fa
  / (تو |شما )?کرد (واقعی )?نیستی(د)? /,
  / کرد (تقلبی|قلابی) /,
  / کردی (ات|ت) (خیلی )?(بد|افتضاح|خراب|مسخره) (است|ه)? ?/,
];

export function asksForProof(text: string): boolean {
  const said = plain(text);
  return PHRASES.some((phrase) => phrase.test(said));
}
