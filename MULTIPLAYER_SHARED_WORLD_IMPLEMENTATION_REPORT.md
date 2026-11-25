# Multiplayer Shared World Implementation Report

## Kopsavilkums

Ieviestas piecas publiskas `lobby-1`–`lobby-5` istabas, autentificēts klātbūtnes katalogs un servera atmiņā glabāts pasaules dzīves cikls ar 60 sekunžu tukšas istabas nogaidīšanu. Multiplayer `Bubble Run` izmanto servera chunk dzelkšņus un orb objektus; orb savākšana tiek pārbaudīta serverī un atlīdzība tiek piešķirta esošajā transakcionālajā misiju/maka plūsmā. Pasaule un savākto orb stāvoklis pēc API restarta nav noturīgs, un spēlētāja pozīcija joprojām pienāk no klienta.

## Pieņemšanas matrica

| Prasība | Stāvoklis | Pārbaudes / robeža |
| --- | --- | --- |
| Piecas publiskas istabas un ne vairāk kā astoņi unikāli konti katrā | Ieviests | `RoomRegistry` sinhroni pārbauda ietilpību un nepieļauj viena konta paralēlu pievienošanos no citas ligzdas. |
| Privātās istabas paliek ārpus publiskā kataloga | Ieviests | Privātie ID ir kriptogrāfiski nejauši; direktorija testa un Socket.IO integrācijas pārbaude apliecina, ka tie netiek publicēti. |
| Klātbūtnes saraksts, pilnas istabas statuss un ainas skaits | Ieviests | `rooms:snapshot` / `rooms:update` sūta publisku identitāti, krāsu un ainu, bet ne pozīcijas vai privāto istabu datus. |
| Pasaules saglabāšana 60 sekundes pēc pēdējā spēlētāja aiziešanas | Ieviests procesā | Atkārtota pievienošanās atceļ taimeri; pēc termiņa publiskajai istabai nākamā pievienošanās izveido jaunu world ID un seed. |
| Privātās pasaules tīrīšana | Ieviests procesā | Tukša privātā istaba un tās pasaules stāvoklis tiek dzēsts pēc tā paša 60 sekunžu termiņa. |
| Deterministiski, ierobežoti pasaules fragmenti | Servera prototips | `cubert-chunks-v1`, profils `supported-spikes-v1`, 1024 vienību fragmenti, divi dzelkšņu augstumi un orb izvietojumi; chunk pieprasījumi ir dalībai piesaistīti un limitēti. |
| Multiplayer Bubble Run dzelkšņu renderēšana un sadursmes izmanto servera fragmentus | Ieviests | Dzelkšņu `x` ir pasaules koordināta, `height` tiek zīmēts pret klienta zemes līmeni un `damage` nāk no servera profila; viena spēlētāja ģenerators paliek nemainīts. |
| Droša ielāde, fragmentu kešs un kustības pauze pie trūkstošiem datiem | Ieviests | Klients veic bootstrap pēc istabas apstiprinājuma/reconnect, pieprasa līdz 5 fragmentiem vienā reizē, tur līdz 12 kešā, atkārto kļūmes un ignorē novecojušas atbildes; bez pieejama fragmenta kustība apstājas un lokālā ģenerēšana netiek izmantota. |
| Multiplayer klienta lokālās monētu balvas | Izslēgtas | Dzelkšņu un orb savākšana multiplayer režīmā nepiešķir lokālas monētas; maka un misiju stāvoklis tiek atjaunots tikai pēc servera savākšanas apstiprinājuma. |
| Kopīgs orb savākšanas stāvoklis un servera atlīdzība | Ieviests ar robežām | Serveris pārbauda autentificētu dalību, `run` ainu, ģenerēto orb ID un pēdējo ziņoto tuvuma pozīciju; orb tiek rezervēta vienreiz, atlīdzība ierakstīta `applyVerifiedEvent` transakcijā un pazušana izplatīta istabai. Pozīcija nav servera simulēta, un state dzīvo tikai atmiņā. |
| Pasaules noturība pēc API procesa restartēšanas | Nav ieviesta | Istabu un pasaules reģistrs ir atmiņā; restartējot procesu, visas pasaules pazūd un tiek izveidotas no jauna. Datubāze netika mainīta. |

## Implementācijas detaļas

- `cubert_api/game/roomRegistry.js` pārvalda piecas publiskās istabas, privātos kodus, 8 spēlētāju limitu, viena lietotāja piesaisti vienai Socket.IO ligzdai, ainu skaitu un publisku direktorijas serializāciju. Istabas operācijas vienas ligzdas ietvaros tiek rindotas.
- `cubert_api/game/worldManager.js` katrai apdzīvotai istabai izveido seed un world ID. Kad pēdējais dalībnieks aiziet, statuss kļūst par `reset_pending`; pievienošanās 60 sekunžu laikā atjauno to pašu pasauli, bet termiņa beigās tā tiek dzēsta. Privāto istabu definīcijas tiek dzēstas kopā ar pasauli.
- `cubert_api/game/chunkGenerator.js` deterministiski ģenerē trīs dzelkšņu vietas katrā chunk un izvēles orb objektus. Atbalstītais profils satur `low-spike` (25 bojājumi) un `high-spike` (30 bojājumi), katram ar 50 svaru, un 0,55 orb iespēju. Atļauts pieprasīt līdz pieciem chunk indeksiem vienā notikumā (`0`–`100000`) un 20 pasaules pieprasījumus 10 sekundēs no vienas ligzdas.
- `cubert_api/game/socket.js` pievieno `rooms:subscribe`, `rooms:snapshot`, `rooms:update`, `world:bootstrap`, `world:chunks:request` un `world:orb:collect`; pasaules pieprasījumiem vajadzīga autentificēta dalība istabā. Orb savākšanas pieprasījumi ir limitēti, piesaistīti servera ģenerētai ģeometrijai un izmanto deterministisku transakcijas notikuma ID; `world:orb:collected` izņem monētu no visu dalībnieku kešiem un identificē serverī noteikto savācēju.
- `src/BubbleRunner.js` abonē direktoriju un atjauno to pēc savienojuma atjaunošanas. `src/game/ui/TitleScreen.jsx` rāda aizņemtību, pilnas istabas stāvokli, dalībniekus/ainas un servera laika atskaiti; klātbūtnes detaļas atveras ar hover/focus vai atsevišķu klikšķa pogu. Aizņemtām istabām ir samazinātas kustības iestatījumu respektējošs akcents.
- `src/game/services/WorldChunkService.js` izolē kešu pēc `worldId`, validē chunk robežas, ierobežo priekšielādi/cache un atceļ vecās atbildes. Tas nosūta savākšanas pieprasījumu, noņem apstiprināto orb no visiem chunk kešiem un bootstrap laikā sinhronizē savākto ID sarakstu; savācēja broadcast un reconnect ļauj atjaunot maka/misiju attēlojumu arī pēc pazudušas ACK atbildes.
- `src/game/core/GameEngine.js` multiplayer režīmā izmanto servera `spike` un `orb` objektus, rāda orb pret lokālo zemes līmeni un pēc sadursmes pieprasa servera apstiprinājumu, nepiešķirot monētas lokāli. Kustība tiek apturēta pie atvienota servera vai vēl neielādēta chunk; solo režīms saglabā esošo savākšanas ceļu.

## Pārbaudes

- API `npm test`: 13 testi izturēti, tostarp Socket.IO/DB integrācija un orb rezervēšanas testi.
- Klienta `npm test -- --runInBand`: 9 kopas, 70 testi izturēti.
- Klienta `npm run build`: production build veiksmīgs ar webpack 5.113.0.
- Divu pārlūku manuāla pārbaude netika veikta; multiplayer pārlūka E2E vide nav konfigurēta.
- `git diff --check`: izpildīts un tīrs abos repozitorijos.

## Nākamais nepieciešamais posms

Lai pilnībā novērstu klienta pozīcijas viltošanu, nākamajā posmā jāievieš servera autoritatīva spēles kustības/sadursmju simulācija. Ja kopīgajam orb stāvoklim jāizdzīvo API restarts vai jāatbalsta respawn, atsevišķi jāizstrādā noturības un dzīves cikla politika. Plašākam kopīgam līmeņa profilam papildus jāievieš citi šķēršļu tipi, jo šī versija atbalsta tikai dzelkšņus.