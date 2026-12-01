# Fluently - Hosting guide (upload the zip, run, done)

## A. Age-r version theke update korle (shobcheye age pora)
1. **Notun `Code.gs`** Apps Script-e paste koro (purono code muche) -> Deploy -> Manage deployments -> pencil -> Version: **New version** -> Deploy.
   (URL bodlabe na. Notun version na dile notun feature kaj korbe na.)
2. Hosting-e **`data/` folder-ta rekhe** baki shob file replace koro (`app.js`, `server.cjs`, `dist/`). `data/` e tomar setting, key, logo ache.
3. App Restart koro. Purono user-ra login korte parbe, tader free trial **update-er din theke 7 din** cholbe.
4. Purono `u_<name>` tab-gulo prottek user-er next login-e nijei notun `Data` sheet-e chole ashbe ar purono tab muche jabe
   (age check kore, tarpor muche). Tomar kichu korte hobe na.

> **Ei update-e (v2.1):** prottek user-ke **ekbar notun kore login** korte hobe (purono login-e device-er hishab chilo na). Tarpor thekei "ek account = ek device" cholbe.

> **Ei update-e (v3):** notun `Code.gs` Apps Script-e paste kore **Deploy -> Manage deployments -> New version** korte hobe (eta **Settings** tab-e app-er settings encrypted kore backup rakhe).
> Er fole host-er disk muche gele-o (free hosting-e hoy) key, daam, logo, login shob nijei fire ashe. Admin -> Settings -> System check-e "Settings backup" dekho.

## B. Prothombar install
### 1. Upload
File Manager-e zip upload kore **Extract** koro (public_html er *baire* folder bhalo, jemon `ielts-app/`).
Folder-e `app.js`, `server.cjs`, `dist/`, `apps-script/` thakbe. **npm install lagbe na.**

### 2. Run (Node.js 18+, 20 hole bhalo)
- **cPanel**: Setup Node.js App -> Create Application -> Node 18+ -> Application root = oi folder -> Startup file = `app.js` -> Create -> Run/Restart.
- **Onno host / VPS**: `node app.js` (ba `npm start`).
- Site **HTTPS**-e rakho (microphone ar phone notification-er jonno) ar host-e **WebSocket** on thakte hobe (Live Voice-er jonno).
- App folder-e lekhar permission lagbe (`data/` banay).

### 3. First login (admin)
**SRH_Hacker** / **Pass123** -> sathe sathe password bodlao (@SRH_Hacker chip-e click ba Admin -> Settings).

### 4. Database (Admin -> Google Sheet)
1. Notun Google Sheet -> Extensions -> Apps Script -> `apps-script/Code.gs` paste.
2. Upore `API_SECRET` e lomba random string dao.
3. Deploy -> New deployment -> Web app -> Execute as **Me**, access **Anyone** -> `/exec` URL copy.
4. Admin panel-e URL + secret -> **Test connection** -> **Save & connect**.

### 5. Baki setup
- **Admin -> Gemini API keys**: key add koro.
- **Admin -> Billing**: trial koy din, plan ar daam (taka), bKash/Nagad number, bank details dao. (Default 2 ta plan **placeholder** - daam bodle nao.)
- **Admin -> Contact**, **Branding** (logo/name).

## C. Free trial ar payment (Admin -> Billing / Payments)
- Notun user signup korle **7 din free** (Billing-e koy din thik korte paro, 0 dile trial nai). Trial-er din sesh hole user-er app-e
  shudhu **"Buy subscription"** screen dekhabe (planner ar Dania bondho; server-e-o block kora).
- **Billing** tab-e: plan (naam, koy din, **daam taka-y** - jokhon khushi bodlao), bKash number, Nagad number, bank (bank name, account name,
  account number, **routing number**, **branch**). **Je gulo khali rakhbe sheta user-ke dekhabe na.** Billing puro OFF korle sobai free.
- User koray: plan choose -> number/bank-e taka pathay (Copy button ache) -> **TrxID + je number theke dise** likhe Submit.
- **Payments** tab-e tumi request dekho (lal badge + bell-e notification ashe): TrxID tomar bKash/Nagad/bank app-e milaye **Approve** (din bodle dite paro) ba
  **Reject** (karon likhe dile user dekhbe). Approve korle user-er screen **nijei** khule jay ar tar bell-e "Payment approved" ashe.
  Same TrxID dui bar neya jay na. Keu nijey nijey subscription chalu korte pare na - shudhu tumi approve korle hoy.
- Users tab-e prottek user-er **Access** (trial 5d / subscribed 20d / expired), koto taka dise. Button: **+ Days** (free din dao), **End access**, **Message**.
- Renew korle din **age-r sesher sathe jog** hoy.

## C2. Ek account = koyta device? (Admin -> Settings -> Devices per account)
Default **1**: ekta account ekshonge **shudhu ekta phone/computer-e** login thake. Keu nijer account onno device-e login korle **age-r device ta nijei logout** hoye jay
(login page-e likha dekhay: "You were signed out because this account was opened on another device") - tai ekjon subscription niye onekke diye chalano jay na.
- Sonkha 1 theke 5 porjonto bodlano jay. Komale beshi device sathe sathe logout hoye jay.
- Admin (tumi) shob device-e login thakte paro, tomar upor sima nai.
- Users tab-e prottek user-er **Devices** column (koyta signed in, hover korle kon browser) ar **Sign out** button (phone hariye gele / account share hole shob device theke logout).
- User password bodlale ba tumi password reset korle onno shob device logout hoy.
- Live Voice cholte thakle-o onno device-e login holey oi voice session bondho hoy.

## D. Notification (Admin -> Notifications)
**To:** te **Everyone** ba **specific user(der) naam** (type korle suggestion ashe, 50 jon porjonto). Specific dile **shudhu tader kache** jabe, onno keu dekhbe na.
Prottek message-e "x/y seen", khule dekhle **k dekhse (somoy shoho)** ar **k dekhe nai** (500 jon-er beshi user hole shudhu **koto jon dekhe nai** sonkha dekhabe, naam na).
Phone notification: user-ra bell menu-te "Turn on" chaple. Message `data/notifications.json`-e thake.

## D2. Host korar pore thik ache kina dekhbe kibhabe (Admin -> Settings -> System check)
**Run check** chap. Shob **sobuj** hole thik. **Lal** hole ki bolbe hosting-ke seta likha ache:
Node 18+, data folder-e lekhar permission, Google Sheet connection, Gemini key, **HTTPS**, microphone, ar ekta asol **WebSocket** test (Live Voice-er jonno host-e WebSocket on thakte hobe).
Jodi host-e kono kharap hoy (jemon WebSocket bondho) ekhanei dhora porbe, user-ra kichu bujhar age.

Jotodur somvob host-er jhamela ager theke somadhan kora ache:
- Host jodi **ekadhik process** chalay, shobgulo ekoi `data/` folder theke settings, message ar login-er hishab porhe (ekta-te bodlale onnota-o jane).
- Host-er web server-er pichone thakleo prottek visitor-er **asol IP** dhora hoy (nahole shob user ek IP dhore ghonta-y mathro 10 signup hoto).
- `data/`-e lekha na gele server chaltei dey na - ki korte hobe seta log-e lekha thake.

## E. Google Sheet-er notun structure (shudhu 3 ta tab, user joto-i hok)
- **Users**: ek user = ek row, prottek tothya alada column: `username | passwordHash | role | status | resetPassword | createdAt | lastLogin | lastSaved |
  trialEndsAt | subscriptionEndsAt | plan | totalPaid | progressPct | daysCompleted | lessonsCompleted | checkpointsDone | vocabWords | mockTests | latestMock | streakDays | targetBand | examDate | planStart`
- **Data**: ek user = ek row, prottek field alada column (`username | updatedAt | start | target | exam | days | ...`). Notun tab lage na.
- **Payments**: ek payment = ek row.

Sheet-e haate bodlale app-e ~1 minute-e change hoye jay: `status` (active/disabled), `role`, `resetPassword` (temporary password),
`trialEndsAt` / `subscriptionEndsAt` (tarikh, jemon 2026-12-31), ar `Data` tab-er jekono cell (jemon `target` = 7.5).
Sobuj column (progressPct ...) ar `plan`, `totalPaid` app-er likha - bodlale porer save-e abar overwrite.

### Koto user nite pare (sotti kotha)
- Google Sheet-er sima **10,000,000 cell** (user na, *cell*). Ek user-er ~40 cell lage, tai ek spreadsheet-e **~2 lokkho** user-er data dhorbe. 200 tab-er sima ar nai.
- Kintu Sheet database na, spreadsheet. **Ek shonge hajar hajar user** cholle dhir hobe / Google-er quota shesh hote pare. Ami cache, indexed search, ar kom lock diye
  jotota somvob fast korsi (hundred theke kyek hajar user ek shonge thik thakar kotha), kintu **10 million user Sheet-e hobe na**. User onek beshi hole real database (Postgres/Firebase) e jete hobe.
- Admin panel-er Users list **25 jon kore page**, search diye khonja jay.

## F. Logo, Android app
- **Admin -> Branding**: square PNG (512x512) upload -> header, login, icon shob bodle jay.
- **APK**: site HTTPS-e live hole **pwabuilder.com** -> URL dao -> Package for stores -> Android -> zip nao (signing key niraponde rakho).
  APK tomar live site-i full-screen khole, tai design/interactive hubohu ek thake. Address bar lukate PWABuilder-er `assetlinks.json` Admin -> Branding-e paste koro.
  Phone notification APK-te-o kaj kore (Chrome-based).

## G. User password bhule gele
Password hash kora (ekmukhi) - "decrypt" kore dekha jay na (data leak holeo keu password pabe na). User tomar sathe contact korle:
**Admin -> Users -> Reset password**, ba Sheet-er `resetPassword` column-e temporary password lekho. User oi diye dhukbe, tarpor nijei bodlabe.

## H. Admin password bhule gele
`data/config.json`-e `"admin": { ... }` block muche Restart -> abar SRH_Hacker / Pass123. Sathe sathe change koro.

## Safety
- `data/` folder public rekho na, backup rakho (key, secret, settings, notification ache).
- Billing/Contact/key/Sheet link shob shudhu admin bodlate pare.
