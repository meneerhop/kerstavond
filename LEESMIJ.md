# De Bondgenoten – Kersteditie 2026 · The Christmas Games

De spelshow werkt met drie schermen die realtime met elkaar praten:

| Scherm | Adres | Wie |
|---|---|---|
| **Quizmasterdashboard** | `…/#/host` (via de startpagina) | Mitchell, op de laptop |
| **Tv-scherm** (1920×1080) | `…/#/tv/SPELCODE` | laptop → tv (HDMI) |
| **Telefooncontroller** | `…/#/play/SPELCODE` (QR-code op tv) | alle vier de deelnemers |

Techniek: React + TypeScript (Vite), Supabase (PostgreSQL + realtime), hosting op GitHub Pages.

---

## 1. Eenmalig instellen (± 20 minuten)

### A. Supabase-database
1. Ga naar [supabase.com](https://supabase.com) en maak een **nieuw project** aan (gratis plan is genoeg). Je kunt ook een bestaand project gebruiken, want alle tabellen beginnen met `bg_`.
2. Open in het project **SQL Editor** → **New query**.
3. Plak de volledige inhoud van `supabase/schema.sql` en klik **Run**. Je zou "Success" moeten zien.
4. Ga naar **Project Settings → API** en noteer:
   - **Project URL** (bijv. `https://abcd1234.supabase.co`)
   - **anon public key**
5. Controleer bij **Database → Publications** dat `supabase_realtime` de `bg_`-tabellen bevat (het script doet dit automatisch). Zonder realtime werkt het spel ook, maar dan met maximaal 4 seconden vertraging.

### B. Online zetten met GitHub Pages
1. Maak een nieuwe GitHub-repository (bijv. `bondgenoten-kerst`) en zet alle bestanden uit deze map erin.
2. Ga in de repository naar **Settings → Secrets and variables → Actions → New repository secret** en voeg toe:
   - `VITE_SUPABASE_URL` = je Project URL
   - `VITE_SUPABASE_ANON_KEY` = je anon public key
3. Ga naar **Settings → Pages** en kies bij *Source* **GitHub Actions**.
4. Push naar `main`. Na ± 1 minuut staat de site op `https://<jouw-naam>.github.io/<repo>/`.

> **Let op:** de site is privé in de zin dat niemand zonder spelcode kan meedoen en dat het dashboard alleen werkt met jouw herstelcode. Het adres zelf is wel openbaar te bezoeken (dat geldt voor iedere GitHub Pages-site). Er staan geen zoekmachine-tags op. Deel de link dus alleen met de familie.

### C. Lokaal testen (optioneel)
```bash
cp .env.example .env      # vul je Supabase-gegevens in
npm install
npm run dev               # opent op http://localhost:5173 (ook bereikbaar vanaf telefoons op je wifi)
```

---

## 2. Op kerstavond

1. **Laptop:** open de site en klik **Nieuwe spelsessie starten**. Je komt in het dashboard. De standaardvragen worden automatisch geladen.
2. Klik **📺 Tv-scherm openen**, sleep het venster naar de tv en klik daar op **Start tv-scherm** (volledig scherm + geluid).
3. **Cadeautjes** (tab): vul per persoon in hoeveel cadeaus er onder de boom liggen.
4. De tv toont de **QR-code**. Iedereen scant hem en kiest zijn of haar bondje. Mitchell gebruikt **📱 Mijn controller** of scant zelf ook.
5. Bovenin het dashboard zie je wie verbonden is (groen) en wie al geantwoord heeft (geel).
6. **Overzicht & regie → 🎬 Start introductie**: het filmpje van de leider, de titel, de vier bondjes en het rankingbord.
7. **Daarna loopt alles vanzelf**: presentator → antwoorden → uitslag → volgende vraag → rondeuitslag → cadeaus → volgende ronde → eindshow. Laat het dashboard open staan op **één** laptop (het mag achter een ander venster).
8. Een goed antwoord kan een **cadeaurecht** opleveren, verdeeld over de hele avond (bij veel cadeaus soms 2 of 3 tegelijk). Na ongeveer 5 vragen en aan het einde van de ronde volgt een **cadeaumoment**: wie rechten heeft, kiest op zijn telefoon voor wie hij een cadeau pakt. Wie iets krijgt, pakt uit en drukt op **✅ Alles uitgepakt, verder!** Pas dan gaat het spel door. Waren er weinig goede antwoorden, dan krijgen de spelers met de minste rechten er een troostcadeau bij, zodat er nooit een berg ineens ligt. Vergeet iemand dat, dan verschijnt na 90 seconden bij iedereen **Toch verder gaan**. Bij Instellingen stel je in na hoeveel vragen er een cadeaumoment komt (0 = alleen na de ronde).
9. Telefoons, tv en laptop blijven vanzelf aan zolang de pagina open en in beeld is. Zet voor de zekerheid de energiebesparing van de laptop uit en sluit de lader aan.
10. **3D-studio op tv**: de camera kijkt vóór een ronde naar de desks, bij een vraag naar de ledwand en zoomt bij de buzzer in op wie drukt. Hapert het beeld, dan maakt de tv het vanzelf eenvoudiger en schakelt zo nodig terug naar het gewone beeld. Zelf wisselen: druk op de tv-pagina op toets **3**, of zet het uit bij Instellingen. Cadeaus worden gepakt bij de kerstboom, waar Binkie, Jax en Ozzy op wacht zitten. Het licht speelt mee met de buzzer, de laatste 5 seconden, de finale en de winnaar.
11. Ingrijpen kan altijd: **✋ Wacht even**, **⏸ Pauze**, **⏭ Volgende**, of punten corrigeren bij **Deelnemers**. Tijden en automatische functies staan bij **Instellingen**.

**Speel je zelf mee?** Het dashboard verbergt standaard de antwoorden (ze zijn wazig, en je klikt erop om ze te tonen). Laat bij twijfel iemand anders meekijken bij het "wissel"-knopje voor goed/fout.

---

## 3. De acht rondes

| # | Ronde | Werking |
|---|---|---|
| 1 | De Allesweter | 15 meerkeuzevragen, automatisch nagekeken |
| 2 | Het Geheugen | Bord met 20 voorwerpen (30 s), daarna 8 vragen op de telefoon |
| 3 | De Saboteur | Iedereen krijgt een andere geheime opdracht op de telefoon. Die loopt door t/m ronde 7; vlak voor de finale volgt de ontknoping |
| 4 | Raad de hit | Fragment op tv; artiest + titel invullen (beide goed = bonus). **Zet je eigen mp3's in `public/media/muziek/01.mp3` t/m `10.mp3`** |
| 5 | De Snelste | Grote buzzer; de snelste typt zijn antwoord (15 s) en het wordt vanzelf nagekeken; bij fout gaat de beurt door |
| 6 | Wie ben ik? | Hint voor hint; eerder goed = meer punten (5-4-3-2-1); één poging |
| 7 | Alles of niets | Eerst inzet (1/2/3/5, 25 s; te laat = laagste inzet), pas zichtbaar als iedereen heeft ingezet; goed = winst, fout = verlies |
| 8 | De grote finale | Moeilijke vragen, buzzers, open vraag en een laatste inzet |

Open antwoorden worden slim nagekeken (hoofdletters, accenten, lidwoorden en kleine typfouten tellen niet). Wie iets heeft getypt maar vergeet in te sturen, stuurt vanzelf in als de tijd om is. Jij kunt per speler altijd **wissel** klikken voordat je onthult.

## 4. Speciale kaarten
Geef ze bij **Deelnemers**. De speler speelt ze zelf via de tab *Kaarten* op de telefoon, en de tv toont een melding.

| Kaart | Effect |
|---|---|
| 🃏 JOKER | +1 cadeaurecht (alleen als er nog cadeaus voor anderen zijn) |
| 💣 SABOTAGE | Gekozen speler krijgt bij zijn volgende punten maar de helft |
| ✖️2 DUBBELSPEL | Je volgende punten tellen dubbel |
| 🤝 BONDGENOOT | Gekozen speler krijgt jouw volgende punten óók |
| 🎲 ALLES OF NIETS | Bij de volgende inzetvraag mag je 10 inzetten |
| 🔄 WISSEL | Neem een open cadeaurecht over van een andere speler |

## 5. Cadeauregels (worden door de database afgedwongen)
- Niemand kan een cadeau voor zichzelf pakken.
- Wie al zijn cadeaus heeft, kan niet meer gekozen worden.
- Er worden nooit meer rechten uitgedeeld dan er cadeaus liggen, en nooit een recht dat alleen nog voor jezelf te gebruiken zou zijn.
- Het dashboard waarschuwt zolang er minder rechten dan cadeaus zijn uitgedeeld. Je kunt altijd extra rechten geven (tab Cadeautjes → *Geef*).
- Correcties: elk recht kan terug naar *open*, *uitpakken ongedaan maken* of *ongeldig*.

## 6. Als er iets misgaat
| Situatie | Oplossing |
|---|---|
| Telefoon kwijt de verbinding / browser dicht | Gewoon opnieuw de link of QR openen: de telefoon koppelt automatisch terug, de voortgang blijft. |
| Nieuwe telefoon nodig | Deelnemers → **Loskoppelen**, daarna opnieuw het bondje kiezen. Score blijft. |
| Tv-pagina per ongeluk herladen | Opnieuw op *Start tv-scherm* klikken. De stand komt terug. |
| Dashboard op een ander apparaat | Startpagina → *Sessie herstellen* met spelcode + herstelcode (staat bij Instellingen). Klik daarna op **🎛 Regie hier overnemen**. Er is altijd maar één dashboard dat de regie voert, dus punten tellen niet dubbel. |
| Wifi hapert even | Niets doen. Antwoorden, punten en de spelstand worden vanzelf opnieuw verstuurd. |
| Verkeerde punten | Deelnemers → score aanpassen of +/- knoppen. Alles staat in het puntenlogboek. |
| Vraag opnieuw | **↻ Vraag opnieuw starten** (antwoorden vervallen) of **↩ Vraag opnieuw tonen**. |
| Gelijke stand | Gaat vanzelf: wie de meeste goede antwoorden heeft, wint. Zelf bepalen kan vooraf bij Deelnemers → *Gelijkspel-volgorde* (lager = hoger). |
| Pauze | Knop **⏸ Pauze** bovenin: tv en telefoons pauzeren, en de timer loopt daarna verder. |

## 7. Volgend jaar opnieuw
- **Instellingen → Spel resetten** wist scores, antwoorden, kaarten en rechten. Vragen en aantallen cadeaus blijven staan. Of start gewoon een nieuwe sessie.
- **Vragenbank → Exporteren** bewaart jouw vragen als JSON, en via **Importeren** zet je ze terug.
- Vaste standaardvragen staan in `src/content/questions.ts`, de rondenamen en uitleg in `src/content/rounds.ts`.
- Afbeeldingen en de video staan in `public/assets/` en kunnen met dezelfde bestandsnaam worden vervangen.

## 8. Mappen
```
supabase/schema.sql        database, beveiliging en spelregels (draai in Supabase)
src/pages/Tv.tsx           alle tv-schermen
src/pages/Host.tsx         quizmasterdashboard (6 tabbladen)
src/pages/Play.tsx         telefooncontroller
src/lib/speech.ts          presentator: teksten en voorleestijden (opnames in public/media/stem)
src/studio/scene.ts        de 3D-studio: decor, licht, desks en camera
src/studio/dogs.ts         Binkie, Jax en Ozzy als 3D-figuren
src/lib/preload.ts         tv haalt video, stem en muziek vooraf binnen
src/lib/engine.ts          spelverloop: vragen starten, nakijken, punten, buzzer, opdrachten
src/lib/sound.ts           geluidseffecten (live gegenereerd, geen bestanden nodig)
src/content/               vragenbank, rondes, kaarten
public/assets/             jouw logo's, foto's, bakstenen muur, rankingkaders, leidervideo
public/media/muziek/       hier komen je muziekfragmenten
testtools/                 automatisch testen op je eigen computer (zie LEES-EERST.txt)
```
