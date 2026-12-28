# Fågelväder Örskär

En egen app med sträckprognos för fågelskådning på Örskär. Den sätter ett betyg 0–100 på de kommande sju dagarna. Väder för Örskär och för platser längs sträckvägarna hämtas från [Open-Meteo](https://open-meteo.com) (CC BY 4.0, ingen nyckel behövs). Reglerna och alla gränser finns högst upp i `strack.js`.

Appen publiceras med GitHub Pages på [zinkz1.github.io/F-gelv-der-rskar](https://zinkz1.github.io/F-gelv-der-rskar/). Öppna länken på mobilen och lägg den på hemskärmen.

- **Mars–april:** vind från syd till sydväst, högst 10 m/s, och värmeinbrott, som ger mest poäng första dagen. Molnigt väder ger plus. Klart och soligt ger avdrag som växer med varje klar dag i rad, eftersom fåglarna då går för högt. Dimma ger avdrag.
- **Maj–juni:** vind från syd, helst sydost, högst 10 m/s, och varmluft. Lätt regn kl 02–06 ger plus eftersom det kan ge nedfall. Samma regler för moln och dimma som i mars–april.
- **Mitten av augusti–november:** flera dygn i rad med ostlig vind över Finland och Baltikum och bra väder för att lyfta där. Nattregn som slutar på morgonen eller vind som mojnar ger plus. Det ska vara svag vind på Örskär under förmiddagen. Dessutom ger **östliga sångare** (tajgasångare och kungsfågelsångare) upp till 40 poäng (se nedan).

Utanför säsongerna visas reglerna för nästa säsong som förhandsvisning. Säsongen kan också väljas i menyn.

## Testa dagar i efterhand

Under fliken **Testa dagar** väljer du ett datum som har varit. Appen hämtar vädret för dagen och visar vilket betyg den hade gett, och betygen för dagarna runt omkring. Du kan spara dagen med ditt eget omdöme (Dålig, Medel, Bra eller Mycket bra) och en anteckning. Under **Mina dagar** står ditt omdöme bredvid appens betyg, som underlag för att justera reglerna.

- Från 2022 används Open-Meteos arkiv med tidigare prognoser (Historical Forecast API), med samma värden som prognosen.
- För äldre dagar används ERA5-arkivet. Där saknas vind och temperatur på 1 500 m, så betyget blir ungefärligt.
- Mina dagar sparas bara i webbläsaren.

## Appen lär sig av dina dagar

När du sparar en dag sparas också ett väderfingeravtryck. Det innehåller vinden över sträckvägen de tre senaste dygnen och natten innan, vind och regn på Örskär, moln, antal klara dagar i rad, värmeinbrott och dimma. När appen sätter betyg på en dag jämför den med dina sparade dagar från samma säsong:

- Om dagen liknar dina bra dagar höjs betyget, och om den liknar dina dåliga dagar sänks det. Ett bra omdöme kan bara höja och ett dåligt bara sänka.
- Ju fler och mer lika dagar, desto mer väger dina omdömen. Som mest flyttas betyget halvvägs mot ditt omdöme.
- Dagen visar vilken av dina dagar den liknar mest, markerat med ★.
- När du testar en sparad dag räknas betyget utan den dagen själv, så att du ser vad appen hade sagt utan ditt omdöme.

Vikterna och känsligheten finns i `FW` och `LEARN` i `strack.js`.

## Östliga sångare

Höstbetyget har en del för väder som ger tajgasångare och kungsfågelsångare, och dagen får poäng efter den regel som passar bäst. Delarna i höstbetyget väger: östliga sångare 40, ostlig vind uppströms 25, förmiddag på Örskär 25, lyftväder i öster 5 och nedfall 5. Regn på Örskär under natten var inte vanligare på dagar med fynd av någon av arterna, så nedfall väger lite.

### Tajgasångare

Regeln bygger på 14 dagar med 4–10 tajgasångare på Örskär 2011–2024. Vädret de dagarna (ERA5 från Open-Meteo, tolv platser från Oslo till Moskva) jämfördes med alla andra dagar 1 september–20 oktober 2011–2025.

- **Högtryck över Finland** (11 av 14 dagar): i snitt cirka 1021 hPa mot 1014 hPa en vanlig höstdag. Ibland hade högtrycket byggts upp snabbt, 12–27 hPa på två dygn efter en front. Det högsta trycket låg över mellersta Finland och Bottenhavet.
- **Lugnt på Örskär på morgonen**: 13 av 14 dagar hade högst 5 m/s.
- **Regn under natten längs sträckvägen och uppehåll på Örskär på morgonen** (3 av 14 dagar, vid lågtryck). Bara cirka 8 % av andra höstdagar ser ut så.
- **Säsong**: alla dagar låg mellan 8 september och 12 oktober, de flesta mellan 15 september och 5 oktober.
- Bara hälften av dagarna hade ostlig vind, och regn på Örskär under natten var inte vanligare än andra dagar.

Med reglerna får 12 av 14 tajgadagar minst 50 i betyg och 10 av 14 minst 60, mot 4 respektive 1 med de första reglerna. Dagarna med sju fynd 26–28 september 2017, som inte användes för att ta fram regeln, får 81–86. Regeln bygger på få dagar och kan behöva justeras när fler dagar kommer in. Många av dagarna är helger, så dagar då ingen var ute saknas i underlaget.

### Kungsfågelsångare

Regeln bygger på 31 dagar med fynd av kungsfågelsångare på Örskär 1996–2026 (Artportalen). Vädret jämfördes med alla andra dagar 25 september–5 november 1996–2026.

- **Vind från nordost via ost till syd över Finska viken och Ryssland** (Kotka, S:t Petersburg och mellersta Finland) de två senaste dygnen: 58 % av fynddagarna mot 24 % av andra dagar. Sydostlig vind var vanligast: 30 % mot 7 %.
- **Lugnt på Örskär på morgonen** (högst 5 m/s): 74 % mot 43 %. Båda samtidigt: 42 % mot 10 %.
- **Säsong**: fynd från 27 september till 1 november, två tredjedelar mellan 1 och 15 oktober.
- Lufttrycket över Finland skilde sig inte från andra dagar, till skillnad från tajgasångaren.

Med regeln får 17 av 31 fynddagar minst 50 i betyg och 10 minst 60, mot 10 respektive 3 innan. Dagarna som missas hade oftast blåst på Örskär, till exempel 1999-10-07–11 med 25 fåglar och 8–9 m/s. Vanliga dagar med minst 60 i betyg blir cirka 4–6 per höst.

### Andra östliga rariteter

Sex dagar med rariteter på Örskär (Artportalen) jämfördes med reglerna: 2000-10-06 (brunsångare), 2007-10-06 (sibirisk piplärka, kungsfågelsångare), 2016-10-12 (sibirisk järnsparv, brunsångare, mindre flugsnappare), 2017-09-30 (sibiriska piplärkor, tajgasångare), 2024-09-23 (brunsångare, tajgasångare) och 2025-10-25 (sibirisk piplärka, kungsfågelsångare).

- Alla sex dagarna var lugna på Örskär på morgonen (1,7–4,6 m/s), och ingen hade västlig vind uppströms natten innan. Vinden kom från nordnordost, ost, sydost eller syd.
- Fem av sex hade inget regn på Örskär under natten.
- Tre av dagarna var redan med som tajgasångar- eller kungsfågelsångardagar, så rariteterna verkar komma med samma väder.
- 2016-10-12 användes inte när reglerna togs fram, men fick ändå 75–81 i betyg.

Efter jämförelsen räknar regeln för ostlig vind uppströms nu nordost till sydsydost (45–160°, bäst 100°) i stället för nordost till sydost (45–135°). Dagarna får nu 51–92 i betyg.
