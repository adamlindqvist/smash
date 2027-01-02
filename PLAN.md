# SMASH! – implementationsplan för milstolpe 1

Status: **alla fyra milstolpar är byggda** (2026-12-31) och testade på Mac och simulerad iPad. Kvar: långprov på er riktiga iPad.

Dokumentet nedan är den ursprungliga planen för milstolpe 1. Där staden krävde ändringar gäller koden: ritbudgeten är nu 300 anrop och 450 000 trianglar, och poolen har 64 fysikkroppar. Kartan ligger i `src/world/town.ts`, känslan i `src/config/tuning.ts`.

**Mål:** det ska vara roligt att krossa en och samma bil om och om igen, på en iPad, för en treåring som inte kan läsa.

**Visuellt facit:** [målbilden](reference/0-malbild.png). Så här nära kommer vi i realtids-3D: [spelvyn](reference/1-spelvy.png), [Buster](reference/2-buster.png).

---

## Beslut att godkänna

Jag avviker från din specifikation på fem punkter. Säg till om du vill ha någon annorlunda, annars gäller förslaget.

| # | Din spec | Mitt förslag | Varför |
|---|---|---|---|
| 1 | `@react-three/rapier` | Använd fysikmotorn Rapier direkt, utan React-lagret | Hit stop, återanvända bildelar och exakt ordning mellan input, fysik och kamera kräver egen kontroll över varje steg. React-lagret är byggt för en komponent per objekt. |
| 2 | Tailwind och drei från start | Vänta med båda | Gränssnittet är en joystick och två knappar. Vanlig CSS räcker. De går att lägga till senare. |
| 3 | Ljud i milstolpe 2 | Fyra ljud redan i milstolpe 1: sving, träff, krasch och landning | En tyst smäll känns svag. Utan ljud kan vi inte bedöma om milstolpens mål är nått. |
| 4 | Bilen byts mot delar vid träff | Bilen går sönder i två steg | Slag 1 ser ut som din målbild: bucklad huv, taket, ett hjul och två klossar flyger. Slag 2 spränger resten. Varje tryck ger belöning, och båda stegen använder samma kod. |
| 5 | Kamera cirka 40° nedåt | 35° nedåt, vriden 26,5° åt sidan | Det är vinkeln jag räknade fram ur din målbild. |

**Förväntningar på milstolpe 1:** hus, träd och hela staden kommer först i milstolpe 3. Milstolpe 1 har väg, trottoarkant, gräs med knoppar, låga häckar som gräns, Buster och en bil. Den ser alltså tommare ut än målbilden.

---

## 1. Arkitektur

**En enda spelloop.** React startar scenen och ritar knapparna. Allt som rör sig körs i vanlig TypeScript från ett enda `useFrame`. Inga React-uppdateringar sker under spel.

Ordningen är alltid densamma:

```
input → smash-logik → rörelse → fysik (fasta steg, 60 Hz) → krossning
      → animation → effekter → kamera → ljud → rendering
```

- **Fast fysiksteg** på 1/60 s, högst 3 steg per bildruta, med interpolering däremellan. Spelet beter sig då lika på 60 och 120 Hz.
- **Två klockor.** Speltiden kan frysas vid hit stop. Realtiden driver kameraskakning, stjärna och knappar, så att bilden aldrig känns hängd.
- **Händelser mellan system.** Smash-logiken skickar till exempel `impact`. Effekter, ljud och kamera lyssnar. Då kan de justeras var för sig.
- **Zustand** används bara för sådant gränssnittet visar: laddning, ljud av/på, kvalitetsnivå.
- **All känsla på ett ställe.** Hastigheter, tider, krafter och skakning ligger i `config/`.

## 2. Beroenden

Jag har provat React, Three.js, fiber, Zustand och Howler ihop i ett slängprojekt utanför mappen: typkontroll, bygge och start i webbläsaren fungerar. Där kördes Rapier 0.19 via React-lagret. Version 0.21 är provad för sig, i Node.

| Paket | Version | Roll |
|---|---|---|
| react, react-dom | 19.3 | Uppstart och knappar |
| three | 0.188, låst | Rendering |
| @react-three/fiber | 9.8 | Kopplar React till Three.js |
| @dimforge/rapier3d-compat | 0.21, låst | Fysik |
| zustand | 5.1 | Gränssnittets tillstånd |
| howler | 2.2 | Ljud, inklusive upplåsning på iOS |
| vite, typescript | 8.4, 7.1 | Bygge |
| vitest, playwright | 5.1, 1.66 | Tester |

- `three` låses exakt eftersom det ändras ofta. Version 0.188 har till exempel tagit bort `GTAOPass`, skuggeffekten som referensbilderna använder.
- Testbygget blev cirka 1,2 MB komprimerat. Det mesta är 3D- och fysikmotorn.
- Howler har inte uppdaterats sedan 2023. Det är stabilt och litet, men allt ljud går via en egen modul så att det kan bytas.

## 3. Filstruktur

```
src/
  main.tsx, App.tsx          uppstart, laddning, scen
  config/                    tuning.ts (känsla), quality.ts (nivåer), palette.ts
  core/                      loop.ts, clock.ts, events.ts, pool.ts, math.ts
  input/                     inputState.ts, keyboard.ts, touch.ts
  physics/                   world.ts (steg, kollisionsgrupper)
  player/                    controller.ts, smash.ts, targeting.ts
  character/                 busterModel.ts, rig.ts, animator.ts, poses.ts
  destruction/               types.ts, system.ts, fragments.ts, defs/car.ts
  world/                     playground.ts, studs.ts, bounds.ts
  render/                    materials.ts, geometry.ts, lighting.ts
  camera/                    followCamera.ts, shake.ts
  fx/                        fxSystem.ts, burst.ts, ring.ts, dust.ts, debris.ts
  audio/                     audio.ts, sounds.ts
  ui/                        TouchControls.tsx, RotateHint.tsx, ui.css
  debug/                     hud.ts, colliders.ts, testHooks.ts
tests/                       enhetstester och uthållighetstest
```

`reference/` ligger kvar som facit och ingår inte i spelet.

## 4. Buster: modell och animation

**Modell.** Formerna från referensscenen återanvänds, men förenklas och slås ihop.

| | Referensen | Mål i spelet |
|---|---|---|
| Buster | 183 000 trianglar, 72 ritanrop | högst 25 000 trianglar, 1–2 ritanrop |
| Bil, hel | 88 000 trianglar, 99 ritanrop | högst 12 000 trianglar, 2 ritanrop |

Alla delar slås ihop till ett enda nät med vertexfärger och ett skelett. Varje del följer exakt en led, så rörelserna ser ut som en riktig leksak och hela figuren ritas på en gång.

**Leder (16):** rot, höft, bröst, huvud, hår, samt axel, armbåge, näve, höftled och fot på båda sidor, plus en led för squash och stretch.

**Animation i lager:**

1. **Grundlager:** stå, springa, hoppa, falla, landa. Springcykeln styrs av tillryggalagd sträcka, så att fötterna inte glider.
2. **Slaglager:** överkroppen, ovanpå grundlagret. Därför kan han springa och slå samtidigt.
3. **Fjäderlager:** hår, huvud och nävar släpar efter. Det ger tyngd utan att göra styrningen seg.

I vila andas han, ser sig omkring och knyter nävarna då och då.

## 5. Rörelse och kollision

Buster är en kapsel som styrs av Rapiers karaktärskontroll. Fysiken kan aldrig knuffa omkull honom.

| Startvärde | |
|---|---|
| Toppfart | 6 enheter/s (Buster är 2,4 enheter hög) |
| Tid till toppfart / stopp | 0,15 s / 0,12 s |
| Hopphöjd | 1,6 enheter, snabbare fall än stigning |
| Förlåtande hopp | 0,12 s efter en kant, 0,15 s före landning |

- Riktningen är relativ till kameran: uppåt på joysticken är alltid uppåt på skärmen.
- **Lösa bildelar blockerar aldrig Buster.** Han sparkar undan dem genom att springa in i dem.
- Han glider längs hinder i stället för att fastna.
- Hamnar han utanför området, eller sitter fast i 1,5 s trots styrning, flyttas han mjukt till närmaste fria plats.

## 6. Smash, fysik och krossning

**Slaget (cirka 0,4 s):**

| Tid | Händelse |
|---|---|
| 0 ms | Knappen trycks. Målet väljs och kroppen börjar vrida sig i nästa bildruta. |
| 0–90 ms | Uppladdning, kort glid fram mot målet (högst 1,2 enheter) |
| 90–150 ms | Näven svingas |
| 150 ms | **Träff:** kraft, effekter, ljud och 50 ms hit stop |
| 150–400 ms | Genomsving och återgång. Nästa slag kan redan köas. |

- Vänster och höger näve turas om. Håller man knappen inne upprepas slagen.
- Målet väljs efter avstånd och riktning inom 3,2 enheter. Barnet behöver aldrig sikta.
- Finns inget mål slår han ändå, med sving och ljud.
- Under slaget springer han vidare med 60 % fart.
- I luften i milstolpe 1 blir det ett vanligt slag. Markslaget kommer i milstolpe 2.

**Krossbara objekt beskrivs med data**, så att träd och hus senare blir nya beskrivningar och inte ny kod:

```ts
interface DestructibleDef {
  parts: PartDef[];          // form, enkel kollisionsform, massa, plats
  stages: StageDef[];        // vilka delar som lossnar vid slag 1, slag 2 ...
  impulse: ImpulseDef;       // riktning, lyft, spridning, rotation
  fragmentLifetime: number;  // 3,5 s
  rebuildDelay: number;      // 4 s
  sounds: SoundSet;
  effects: EffectSet;
}
```

**Bilens livscykel:** hel → bucklad → krossad → byggs ihop → hel

- **Hel:** ett enda nät och en enda låda som kollisionsform.
- **Delar:** cirka 14 (chassi, nos, huv, två dörrar, kupé, tak, bagage, två stötfångare, fyra hjul). Hjulen har runda kollisionsformer så att de rullar iväg.
- **Städning:** delarna krymper bort efter 3,5 s och går tillbaka till poolen.
- **Ihopbyggnad:** delarna poppar ihop med en liten studs. Står Buster i vägen byggs bilen på en av två andra platser, så att det alltid finns något att krossa.

**Poolen** har 40 fysikkroppar som skapas vid start och aldrig fler. I mitt prov krossades 40 delar 500 gånger i rad: antalet kroppar var oförändrat, ingen del föll genom marken och ett fysiksteg tog i snitt 0,05 ms på din Mac.

**Småskräp är bara utseende.** Små klossar och damm följer enkla kastbanor utan fysikmotor.

## 7. Kamera

- 35° nedåt, vriden 26,5°, 40° synfält, cirka 11 enheter bort. Riktningen ändras aldrig.
- Mjuk följning som är oberoende av bildfrekvens, med högst 1,2 enheters förskjutning i springriktningen.
- Skakning högst 0,15 enheter i 0,25 s, riktad längs slaget. Ingen rotation, eftersom det kan ge obehag.
- Vid slag 2 zoomar kameran ut 6 % och glider tillbaka.
- Himlen syns knappt i den här vinkeln. Den blir en enkel blå toning som mest märks i plastens reflexer.
- Hantering av skymmande hus väntar till milstolpe 3, när det finns hus.

## 8. Styrning

**iPad**
- Joysticken dyker upp där tummen landar på vänstra halvan. En blek joystick syns i vila som ledtråd.
- Knapparna har målbildens utseende och plats. Träffytan är 25 % större än den synliga knappen.
- Varje finger följs för sig, så att man kan springa, hoppa och slå samtidigt.
- All input nollställs om en beröring avbryts, appen tappar fokus eller skärmen vrids.
- Scroll, zoom, textmarkering och långtrycksmeny stängs av. Säkra ytor respekteras.
- I stående läge visas en bild som visar att man ska vrida plattan.

**Dator:** WASD eller piltangenter, mellanslag för hopp, F eller vänster musknapp för smash, R för återställning.

**Begränsning:** en webbsida kan inte stänga av iPadens systemgester. Lägg spelet på hemskärmen och slå på **Guidad åtkomst** när barnet spelar. Jag förbereder spelet för hemskärmen.

## 9. Rendering och prestanda på iPad

**Budget per bildruta, inklusive skuggor**

| | Referensscenen | Mål i milstolpe 1 |
|---|---|---|
| Ritanrop | 3 080 | högst 120 |
| Trianglar | 8,0 miljoner | högst 400 000 |

Så når vi dit:

- **Ingen skuggeffekt i efterhand (AO).** Jag renderade scenen [med och utan](reference/6-med-och-utan-ao.png). Skillnaden syns knappt, men ritanropen halveras.
- **Ett delat plastmaterial** med vertexfärger och en förberäknad miljöspegling.
- **En skuggkarta** på 2048 pixlar som följer Buster.
- **Knoppar på gräset** ritas instansierat, med enklare form, i block som hoppas över utanför bild.
- **Upplösningen** begränsas till 1,5 gånger CSS-pixlar. Kantutjämning är på.
- **Allt värms upp vid start.** Alla effekter ritas en gång bakom laddningsbilden, annars hackar det vid allra första slaget.
- **Inga nya objekt per bildruta** i spelloopen.

Tre kvalitetsnivåer finns som fasta inställningar. Automatisk anpassning kommer i milstolpe 4.

**Som det blev:** fem nivåer, och spelet växlar ned själv när mer än var tionde bildruta är sen. Är även den lägsta nivån långt från 60 FPS ritas jämna 30. Datorer börjar på Hög och en iPad Pro från 2017 på Minst. Det som passade iPaden sparas i en vecka. `?quality=minimal&fps=30` provar 30 FPS direkt.

## 10. Steg i milstolpe 1

Vid de två markerade stoppen provar du på iPad innan jag går vidare.

1. **Projektgrund.** Git, Vite, TypeScript i strikt läge, tester, mappstruktur.
   *Klart när:* bygge och tester går igenom och en tom scen visas på iPad via hemnätverket.
2. **Modeller och prestandaprov.** Förenklade nät för Buster och bilen, material, ljus, mark.
   *Klart när:* scenen håller budgeten och liknar målbilden.
   **🛑 Stopp 1:** håller iPaden 60 FPS, och ser det rätt ut?
3. **Rörelse och kamera.** Spelloop, tangentbord, springa, hoppa, gränser, följkamera.
   *Klart när:* det är kul att bara springa omkring.
4. **Touch.** Joystick, knappar, nollställning, stående läge.
   *Klart när:* spring, hopp och slag fungerar samtidigt med tre fingrar.
5. **Busters animationer.** Vila, spring, hopp, landning och två slag, med fjädrar.
   *Klart när:* han ser levande ut stillastående och tung i rörelse.
6. **Krossbar bil.** Delar, pool, två steg, städning, ihopbyggnad.
   *Klart när:* bilen kan krossas och byggas ihop 500 gånger utan att något växer.
7. **Smash.** Målval, slagets tidslinje, hit stop, köade slag.
   *Klart när:* ett tryck nära bilen alltid träffar.
8. **Effekter och ljud.** Stjärna, chockvåg, damm, skräp, kameraskakning, fyra ljud.
   *Klart när:* bild, ljud och kraft kommer i samma ögonblick.
   **🛑 Stopp 2:** är det roligt? Här provar barnet.
9. **Finjustering.** Känslan justeras efter provet, sedan uthållighetstest och genomgång av kriterierna.

Ljuden genereras av ett eget skript, så att vi slipper licensfrågor.

## 11. Test och verifiering

**Automatiskt**
- *Enhetstester* för ren logik: input från flera fingrar, målval, slagets tidslinje, bilens livscykel, poolen.
- *Uthållighetstest i webbläsare:* 500 krossningar med snabbspolad tid. Antalet fysikkroppar, geometrier och texturer ska vara oförändrat och minnet ska plana ut.
- *Bygget* stoppas av typfel.
- *Till vardags:* `npm test` (60 bilar i stället för 500) och `npm run test:browser` (utan de långa testerna, märkta `@long`). Webbläsartesterna provar det senaste bygget, så kör `npm run build` först.
- *De tunga testerna hör hemma i CI* och körs inte i en arbetssession, se `CLAUDE.md`. GitHub kör webbläsartesterna vid varje push, och krossar alla 500 bilar vid varje push till `main`. `npm run test:full` bygger och kör allt på en dator med grafikkort.

**På riktig iPad** – en simulator säger inget om prestanda
- `?debug` visar FPS, längsta bildruta, ritanrop och antal fysikkroppar.
- 10 minuters spel i sträck, för att se om plattan blir varm och tappar fart.
- Avbrott: byt app, lås skärmen, vrid plattan och lägg hela handen på skärmen mitt i ett slag.

**Med barnet:** ge plattan utan förklaring. Förstår barnet inom fem sekunder? Vill barnet krossa bilen igen?

| Acceptanskriterium | Verifieras genom |
|---|---|
| Startar direkt i spel | Steg 8, webbläsartest |
| Rörelse, hopp och smash med touch och tangentbord | Steg 3, 4 och 7 |
| Rörelse och smash samtidigt | Enhetstest och iPad |
| Buster känns stark och uttrycksfull | Stopp 2 |
| Bilen går i igenkännbara delar | Steg 6, jämförelse med målbilden |
| Omedelbar och tillfredsställande träff | Steg 8, stopp 2 |
| Bilen byggs ihop och kan krossas igen utan omstart | Uthållighetstest |
| Inget växer i minne eller fysik | Uthållighetstest |
| Spelbart på iPad | Stopp 1 och 2, 10-minuterstest |
| Bygger utan typfel | Bygget |

## 12. Risker

| Risk | Åtgärd |
|---|---|
| iPaden klarar inte utseendet i 60 FPS | Provas redan i steg 2, innan spelet byggs. Först sänks upplösningen, sedan skuggorna, sist materialet. |
| Buster tappar charm när modellen förenklas | Jämförs sida vid sida med referensen vid stopp 1. Ansikte, nävar och hår får behålla flest detaljer. |
| Det hackar vid första slaget | Allt värms upp bakom laddningsbilden. Mäts som längsta bildruta. |
| Slaget känns segt trots uppladdningen | Kroppen reagerar i nästa bildruta. Alla tider ligger i en fil och justeras vid stopp 2. |
| Ljudet är tyst på iPad | Låses upp vid första beröringen och testas på riktig enhet. |
| Barnet råkar lämna spelet | Hemskärm och Guidad åtkomst. |
| Omfånget växer | Hus, träd, markslag och kedjereaktioner byggs inte i milstolpe 1. |
| Buster liknar Hulken | Går bra hemma. Designen måste göras om före offentlig publicering. |

## Vad jag behöver från dig

- Godkännande av planen, med eventuella ändringar i de fem besluten.
- Vilken iPad-modell barnet använder. Tills jag vet det siktar jag på en modell från 2020 eller senare.
- Några minuter med iPaden vid stopp 1 och stopp 2.

---

# Spargris och hattar

Allt som plockas upp sparas också i en spargris på iPaden. När den är full kommer den till barnet, krossas med tre slag och ger en hatt. Priserna ligger i `src/config/savings.ts`, resten av känslan under `piggy` i `src/config/tuning.ts`.

| Steg | Innehåll | Läge |
|---|---|---|
| 1 | Sparade mynt, gris i hörnet, full gris att krossa | byggt |
| 2 | Brandhjälm som följer huvudet | byggt |
| 3 | Propellerkeps, piratmössa, krona, kockmössa och vikingahjälm, och en meny där man tar dem av och på | byggt |
| – | **🛑 Barnet provar på iPad** | |
| 4 | Kompisarna ser varandras hattar och grisar. Bara ägaren kan krossa sin gris | byggt |

Priser: 25, 50, 100, 125, 150 och 200 mynt. När alla hattar är tagna ger grisen bara konfetti.
