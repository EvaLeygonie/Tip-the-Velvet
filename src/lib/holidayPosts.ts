// The holiday posts shown under Marketing → Posts → Holidays. They recur every year. Change the wording here: each text is
// exactly what gets copied, line breaks included.

export interface HolidayPost {
  id: string
  nameSv: string
  nameEng: string
  dateIn: (year: number) => Date
  text: string
}

// Midsummer Eve is the Friday between 19 and 25 June
const midsummerEve = (year: number) => {
  const june19 = new Date(year, 5, 19)
  return new Date(year, 5, 19 + ((5 - june19.getDay() + 7) % 7))
}

export const nextOccurrence = (post: HolidayPost, today = new Date()) => {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const thisYear = post.dateIn(start.getFullYear())
  return thisYear >= start ? thisYear : post.dateIn(start.getFullYear() + 1)
}

export const HOLIDAY_POSTS: HolidayPost[] = [
  {
    id: 'christmas',
    nameSv: 'Jul',
    nameEng: 'Christmas',
    dateIn: (year) => new Date(year, 11, 24),
    text: `🇸🇪 🎄✨ God Jul! ✨🎄

Granen glittrar, glöggen är varm och vi har varit både stygga och snälla. Tip the Velvet önskar er en jul fylld av värme, glitter och precis så mycket bus som ni vill. 🖤

🇬🇧 🎄✨ Merry Christmas! ✨🎄

The tree is sparkling, the mulled wine is warm and we have been both naughty and nice. Tip the Velvet wishes you a holiday full of warmth, glitter and just as much mischief as you like. 🖤

#GodJul #MerryChristmas #TipTheVelvet #BurlesqueSweden #GothenburgBurlesque`,
  },
  {
    id: 'new-year',
    nameSv: 'Nyår',
    nameEng: 'New Year',
    dateIn: (year) => new Date(year, 11, 31),
    text: `🇸🇪 🥂✨ Gott Nytt År! ✨🥂

Ridån går ner för i år. Tack till alla artister, arbetare, volontärer och gäster som fyllt våra kvällar med applåder, fjädrar och kärlek. Nästa år har vi nya hemligheter att klä av. Skål! 💋

🇬🇧 🥂✨ Happy New Year! ✨🥂

The curtain falls on another year. Thank you to every artist, staff, volunteer and guest who filled our nights with applause, feathers and love. Next year we have new secrets to undress. Cheers! 💋

#GottNyttÅr #HappyNewYear #TipTheVelvet #Burlesque #GothenburgEvent`,
  },
  {
    id: 'valentines',
    nameSv: 'Alla hjärtans dag',
    nameEng: "Valentine's Day",
    dateIn: (year) => new Date(year, 1, 14),
    text: `🇸🇪 💘🌹 Glad Alla hjärtans dag! 🌹💘

Idag firar vi all sorts kärlek: till en partner, till flera, till vännerna och inte minst till dig själv. Unna dig något som får dig att känna dig fantastisk. Du förtjänar det. 🖤

🇬🇧 💘🌹 Happy Valentine's Day! 🌹💘

Today we celebrate every kind of love: for a partner, for several, for your friends and above all for yourself. Treat yourself to something that makes you feel fabulous. You deserve it. 🖤

#AllaHjärtansDag #ValentinesDay #SelfLove #TipTheVelvet #Burlesque`,
  },
  {
    id: 'midsummer',
    nameSv: 'Midsommar',
    nameEng: 'Midsummer',
    dateIn: midsummerEve,
    text: `🇸🇪 🌸🌿✨ Glad Midsommar! ✨🌿🌸

Kransen på, strumpebanden spända och nubben kall. Vi omfamnar den magiska årstiden med en nypa burleskglamour. Må er midsommarnatt fyllas av skratt, kärlek och en gnutta dramatik! 🎭

🇬🇧 🌸🌿✨ Happy Midsummer! ✨🌿🌸

Flower crowns on, garters fastened and the schnapps chilled. We're embracing the magical vibes of this joyous season with a sprinkle of burlesque glamour. May your Midsummer night be filled with laughter, love and a touch of theatrics! 🎭

#GladMidsommar #HappyMidsummer #TipTheVelvet #BurlesqueSweden`,
  },
]
