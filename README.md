# Fågelväder Örskär

En egen app med sträckprognos för fågelskådning på Örskär. Den sätter ett betyg 0–100 på de kommande sju dagarna. Väder för Örskär och för platser längs sträckvägarna hämtas från [Open-Meteo](https://open-meteo.com) (CC BY 4.0, ingen nyckel behövs). Reglerna och alla gränser finns högst upp i `strack.js`.

Appen publiceras med GitHub Pages på [zinkz1.github.io/F-gelv-der-rskar](https://zinkz1.github.io/F-gelv-der-rskar/). Öppna länken på mobilen och lägg den på hemskärmen.

- **Mars–april:** vind från syd till sydväst, högst 10 m/s, och värmeinbrott, som ger mest poäng första dagen. Molnigt väder ger plus. Klart och soligt ger avdrag som växer med varje klar dag i rad, eftersom fåglarna då går för högt. Dimma ger avdrag.
- **Maj–juni:** vind från syd, helst sydost, högst 10 m/s, och varmluft. Lätt regn kl 02–06 ger plus eftersom det kan ge nedfall. Samma regler för moln och dimma som i mars–april.
- **Mitten av augusti–november:** flera dygn i rad med ostlig vind över Finland och Baltikum och bra väder för att lyfta där. Nattregn som slutar på morgonen eller vind som mojnar ger plus. Det ska vara svag vind på Örskär under förmiddagen.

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
