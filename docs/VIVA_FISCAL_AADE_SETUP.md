# Οδηγός σύνδεσης: Viva Payments → Viva Fiscal → ΑΑΔΕ (και εναλλακτικά απευθείας myDATA)

Τελευταία ενημέρωση: 28/11/2026. Βασίζεται στα επίσημα docs της Viva (developer.viva.com/viva-fiscalisation) και της ΑΑΔΕ
(myDATA API v2.0.2). Όπου κάτι **δεν** το έχω επιβεβαιώσει από επίσημη πηγή, γράφεται ρητά «ΔΕΝ ΕΠΙΒΕΒΑΙΩΜΕΝΟ».

> **Σημαντικό.** Κανένα αρχείο κώδικα δεν μπορεί να σου εγγυηθεί «1000% νομιμότητα». Η νομιμότητα εξαρτάται από
> (α) τις αποφάσεις του λογιστή σου (τύπος παραστατικού, ΦΠΑ, χαρακτηρισμοί), (β) τις εξουσιοδοτήσεις που θα κάνεις εσύ στο
> gov.gr/ΑΑΔΕ και (γ) την ενεργοποίηση της Viva Fiscal από τη Viva. Ο κώδικας είναι φτιαγμένος ώστε να **μην εκδίδει τίποτα**
> όσο δεν ισχύουν αυτά, και να μη δηλώνει ποτέ επιτυχία χωρίς απάντηση από τη Viva/ΑΑΔΕ.

---

## 1. Ποιο κανάλι θα εκδίδει τα παραστατικά (επίλεξε ΕΝΑ)

| | **Α. Viva Fiscal** (προτείνεται για πληρωμές Viva) | **Β. Απευθείας ΑΑΔΕ myDATA** |
|---|---|---|
| Ποιος στέλνει στην ΑΑΔΕ | Η Viva (πάροχος ηλεκτρονικής τιμολόγησης, αδειοδοτημένη από ΑΑΔΕ) | Εσύ, με δικά σου κλειδιά API |
| Τι χρειάζεσαι | Ενεργοποίηση Viva Fiscal + εξουσιοδοτήσεις gov.gr/ΑΑΔΕ προς τη Viva | Εγγραφή στο myDATA REST API (κλειδιά) |
| Κίνδυνος | Χαμηλός: η Viva υπογράφει και διαβιβάζει | Μεγαλύτερος: εσύ φέρεις την ευθύνη μορφής και διαβίβασης |
| Αν χρειάζεται πιστοποιημένος πάροχος για online πληρωμές με κάρτα | Η Viva **είναι** ο πάροχος | Ερώτηση προς τον λογιστή (βλ. §9) |
| Κώδικας στο repo | `fiscal-issue-sale`, `fiscal-sweep`, `fiscal-email-worker` | `mydata-issue`, `mydata-admin` |

Το κανάλι ορίζεται από το Admin (Connections & APIs → *Issuance channel*). Αν επιλεγεί `mydata`, το `fiscal-sweep` **σιωπά**
(δεν εκδίδει). Αν επιλεγεί `viva_fiscalisation`, το `mydata-issue` δεν εκδίδει. Έτσι μια πληρωμή δεν παίρνει ποτέ δύο παραστατικά.

**Οδηγία:** ακολούθησε το κανάλι Α (§2–§8). Το Β (§9) είναι εναλλακτική.

---

## 2. Τι χρειάζεσαι πριν ξεκινήσεις

1. Λογαριασμός **Viva** για επιχείρηση, και **ξεχωριστός demo λογαριασμός** (demo.vivapayments.com) για δοκιμές. Το DEMO και το LIVE
   έχουν διαφορετικά Merchant ID, API key, Client ID/Secret και Source Code. Ποτέ δεν χρησιμοποιείς τα ένα στο άλλο.
2. ΑΦΜ και στοιχεία της επιχείρησης (επωνυμία, διεύθυνση, ΔΟΥ).
3. Πρόσβαση σε **TAXISnet/gov.gr** με κωδικούς της επιχείρησης (ή του νόμιμου εκπροσώπου).
4. Λογιστής για τις αποφάσεις της §8.
5. Για email στους πελάτες: **δικό σου domain** (βλ. `EMAIL_RECEIPTS.md`). Το https για το site υπάρχει ήδη: οι Edge Functions του Supabase
   είναι https (`https://kvnpixezrebxuvgbznqr.supabase.co/functions/v1/...`) και η φιλοξενία του site συνήθως δίνει https υποτομέα.

---

## 3. Ρύθμιση Viva Payments (DEMO και LIVE ξεχωριστά)

Κάνε τα παρακάτω **πρώτα στο DEMO**, και μετά, όταν όλα δουλεύουν, στο LIVE.

| Περιβάλλον | Dashboard | Secrets στο Supabase |
|---|---|---|
| DEMO | https://demo.vivapayments.com | `VIVA_SANDBOX_*` |
| LIVE | https://www.vivapayments.com | `VIVA_PRODUCTION_*` |

1. **Settings → API Access**: κράτα *Merchant ID* και *API Key*.
2. **Settings → API Access → Smart Checkout Credentials**: δημιούργησε *Client ID* και *Client Secret*.
3. **Sales → Online Payments → Websites/Apps → Payment Sources**: δημιούργησε πηγή πληρωμής και κράτα τον *Source Code*. Βάλε:
   - Success URL / Failure URL: οι https διευθύνσεις του site σου (η εφαρμογή χειρίζεται το `/checkout/return` και επιβεβαιώνει
     την πληρωμή με τη Viva **πριν** δείξει οτιδήποτε).
4. **Webhook**: η Viva το επαληθεύει με GET στο
   `https://kvnpixezrebxuvgbznqr.supabase.co/functions/v1/viva-webhook`. Ο κώδικας απαντά αυτόματα. Το webhook key το παίρνει το
   `viva-setup.sh` από τη Viva και το αποθηκεύει.
5. Αν το site χρησιμοποιεί συνδρομές με αυτόματη ανανέωση: ενεργοποίησε την επιλογή για recurring πληρωμές μέσω API στο
   Payment Source (όπως περιγράφει ο υπάρχων κώδικας `viva-renew`).

Η αγορά ολοκληρώνεται (και **μόνο τότε**) όταν ο server ρωτήσει τη Viva (Retrieve Transaction) και δει status `F`. Η επιστροφή
του πελάτη στο success URL δεν αποτελεί απόδειξη πληρωμής.

---

## 4. Ενεργοποίηση Viva Fiscal (Ελλάδα)

Πηγή: developer.viva.com/viva-fiscalisation/greece (Getting started, FAQ, Fiscalisation for card-not-present sales).

1. **Viva Fiscal** είναι η υπηρεσία της Viva ως πάροχος ηλεκτρονικής τιμολόγησης: υπογράφει το παραστατικό και το διαβιβάζει στην ΑΑΔΕ (myDATA).
   Για να το χρησιμοποιήσεις **δεν** στέλνεις δικά σου δεδομένα στην ΑΑΔΕ.
2. Για πωλήσεις χωρίς παρουσία κάρτας (online) η Viva ονομάζει την υπηρεσία «Fiscalisation for card-not-present sales» και την περιγράφει ως
   **Beta**. Απαιτεί να έχει ενεργοποιηθεί ο ρόλος **AllowFiscalization** στον λογαριασμό σου, κάτι που ζητάς από τη Viva
   (στείλε Merchant ID και ΑΦΜ στην υποστήριξη/τον εκπρόσωπό σου και ζήτησε Viva Fiscal για online πωλήσεις).
3. Στην παραγωγή (LIVE) ενεργοποιείς την υπηρεσία από το self-care της Viva (ενότητα ενσωματώσεων/Viva Fiscal), και πρέπει να έχει σταλεί η
   **Αρχική Απόδειξη (Start Receipt)** πριν τις πωλήσεις. Οι ακριβείς οθόνες αλλάζουν· ακολούθησε τα βήματα στη σελίδα
   *Getting started with Viva Fiscalisation (GR)*.
4. Το fiscal API της Viva καλείται με OAuth token (client credentials). Ο κώδικας χρησιμοποιεί **τα ίδια** Client ID/Secret με το Smart Checkout
   (`VIVA_SANDBOX_*` ή `VIVA_PRODUCTION_*`). **ΔΕΝ ΕΠΙΒΕΒΑΙΩΜΕΝΟ** από σελίδα της Viva ότι αυτό ισχύει για το fiscal API. Αν η Viva σου δώσει
   ξεχωριστά κλειδιά fiscal, αλλάζει μόνο το `_shared/fiscal/token.ts`.

### 4.1 Εξουσιοδοτήσεις στο gov.gr και στην ΑΑΔΕ (μόνο για LIVE)

Η Viva Fiscal δηλώνεται ως πάροχος και λειτουργεί εξ ονόματός σου. Σύμφωνα με το FAQ της Viva (ερώτηση για την ενεργοποίηση):

1. **gov.gr / myTAXISnet → Εξουσιοδοτήσεις**: νέα εξουσιοδότηση προς πάροχο ηλεκτρονικής τιμολόγησης, με ΑΦΜ παρόχου όπως δίνεται στο FAQ της Viva
   (έλεγξε τον αριθμό **απευθείας στη σελίδα της Viva**, μην τον αντιγράψεις από αλλού).
2. **Εφαρμογή ΑΑΔΕ για δήλωση παρόχου (Βιβλιογράφος / ηλεκτρονική έκδοση μέσω παρόχου, ΠΟΛ/Α.1112 άρθρο 6)**: δήλωσε ότι εκδίδεις παραστατικά μέσω
   παρόχου, επίλεξε τον πάροχο **VIVA WALLET S.A. – Viva Fiscal**, και συμπλήρωσε ημερομηνία σύμβασης και έναρξης υπηρεσίας.
   Επίλεξε τα σωστά είδη (λιανική B2C, τιμολόγηση B2B) ανάλογα με αυτά που πουλάς, με τον λογιστή σου.

Χωρίς αυτά τα δύο βήματα η Viva δεν μπορεί νόμιμα να εκδώσει στο όνομά σου στο LIVE.

### 4.2 Τι επιστρέφει η Viva και τι πρέπει να φτάσει στον πελάτη

Η κλήση `receipts:sign` επιστρέφει `ftState`, υπογραφές (`ftSignatures`) και ένδειξη διαβίβασης (`transmissionIndicator`). Η Viva γράφει ότι
οι πληροφορίες υπογραφής πρέπει να τυπώνονται στο παραστατικό που δίνεται στον πελάτη. Το email που στέλνει η εφαρμογή περιέχει τα στοιχεία του
εκδότη, τον αριθμό, ΜΑΡΚ/ID και ποσό. **Δεν παράγεται PDF και δεν εμφανίζεται QR εικόνα.** Αν η νομοθεσία ή η Viva απαιτούν συγκεκριμένη
μορφή (π.χ. QR), πρέπει να προστεθεί (ερώτηση προς Viva/λογιστή).

---

## 5. Απόδειξη ή τιμολόγιο: πώς αποφασίζεται

| Τι πουλάς | Πελάτης ζητά | Έγγραφο (Viva Fiscal) | ftReceiptCase |
|---|---|---|---|
| Βιβλίο / σεμινάριο / συνδρομή | Απόδειξη (προεπιλογή) | Απόδειξη Λιανικής: 11.1 (αγαθά) ή 11.2 (υπηρεσίες) | `FISCAL_SALE_RECEIPT_CASE` (πρόταση: `5139205309155770369`) |
| Βιβλίο (νέο) | **Τιμολόγιο** με ΑΦΜ | Τιμολόγιο: 1.1 (αγαθά) ή 2.1 (υπηρεσίες) με `cbCustomer` | `FISCAL_INVOICE_RECEIPT_CASE` (πρόταση: `5139205309155774466`) |
| Συνδρομή | Τιμολόγιο (προφίλ χρέωσης) | Το ίδιο με παραπάνω | Το ίδιο |

* Αγαθό ή υπηρεσία (11.1 vs 11.2, 1.1 vs 2.1) καθορίζεται από το **ChargeItemCase** του προϊόντος (`FISCAL_CHARGE_CASE_<ΠΡΟΪΟΝ>`).
  Στα παραδείγματα της Viva: αγαθό 24% = `5139205309155246099`, υπηρεσία 24% = `5139205309155246115`.
  **Ο ΦΠΑ κάθε προϊόντος (π.χ. βιβλίο, σεμινάριο, συνδρομή) και αν είναι αγαθό ή υπηρεσία το αποφασίζει ο λογιστής.**
  Οι τιμές για άλλους συντελεστές (13%, 6%) και απαλλαγές βρίσκονται στη σελίδα *ChargeItemCase* της Viva.
* Τα νούμερα «πρόταση» προέρχονται από τα δείγματα της Viva και ΔΕΝ έχουν επιβεβαιωθεί για τις δικές σου πωλήσεις. Επιβεβαίωσέ τα στο **DEMO** (§7).
* Τρόπος πληρωμής: `FISCAL_PAY_ITEM_CASE` (πρόταση: κάρτα `5139205309155246082`). Το κατά πόσο υπάρχει ειδική τιμή για online κάρτα
  **ΔΕΝ ΕΠΙΒΕΒΑΙΩΜΕΝΟ** (ρώτα τη Viva στο DEMO).
* Η εφαρμογή **δεν** εκδίδει απόδειξη σε πελάτη που ζήτησε τιμολόγιο: αν τα στοιχεία τιμολογίου είναι ελλιπή, η έκδοση σταματά με σφάλμα (409) και φαίνεται στο Admin.
* Μετά την πληρωμή τα στοιχεία τιμολογίου **κλειδώνουν** (trigger στη βάση). Διόρθωση = πιστωτικό/νέο παραστατικό, όχι επεξεργασία.
* ΑΦΜ: ελέγχεται το ψηφίο ελέγχου (αλγόριθμος ΑΑΔΕ) στον browser και στον server. Αυτό πιάνει λάθη πληκτρολόγησης, **δεν** αποδεικνύει ότι το ΑΦΜ
  ανήκει στην επωνυμία (μόνο η ΑΑΔΕ ή ο πελάτης το γνωρίζει).
* Μόνο ελληνικά ΑΦΜ υποστηρίζονται στη φόρμα. Τιμολόγια σε πελάτες εξωτερικού (ενδοκοινοτικά κλπ.) θέλουν χωριστές αποφάσεις.

---

## 6. Εγκατάσταση στο Supabase (με σειρά)

```bash
cd ~/path/to/aura-academy
git checkout main && git pull
git checkout -b feature/fiscal-phase4
unzip -o ~/Downloads/aura-fiscal-phase4.zip -d .
python3 scripts/apply-phase4-patches.py --check      # πρώτα έλεγχος
python3 scripts/apply-phase4-patches.py              # μετά εφαρμογή (αν αποτύχει αρχείο, δεν το πειράζει)
./scripts/mydata-test.sh                             # unit tests
git diff --stat                                      # δες τι άλλαξε
```

**SQL (SQL editor του Supabase, με τη σειρά, ένα-ένα):**

1. `scripts/sql/fiscal-live-schema-diagnostic.sql` (μόνο ανάγνωση)
2. `supabase/migrations/20261128090000_fiscal_authz_corrective.sql`
3. `scripts/sql/fiscal-provision-admin.sql`
4. `supabase/migrations/20261128100000_mydata_foundation.sql` (χρειάζεται extension `supabase_vault`)
5. `supabase/migrations/20261128110000_mydata_issuance.sql`
6. `supabase/migrations/20261128120000_mydata_email.sql`
7. `supabase/migrations/20261128130000_book_invoice.sql` (αγορά βιβλίου με τιμολόγιο)
8. Τα tests: `scripts/sql/tests/*.sql` (ζητούμενο: μόνο `PASS`)

**Secrets και deploy:**

```bash
./scripts/viva-setup.sh --dry-run      # δες τι θα κάνει, χωρίς αλλαγές
./scripts/viva-setup.sh                # διαδραστικά
```

Στο μενού:
1. `1 → demo`: αποθήκευση των DEMO Viva credentials (ελέγχονται απευθείας με τη Viva).
2. `2 → demo`: fiscal προφίλ DEMO (ΑΦΜ, σειρά, case codes, ΦΠΑ ανά προϊόν).
3. `4`: Resend.
4. `3 → demo`: ενεργοποίηση DEMO (`VIVA_ENV=sandbox`, `FISCAL_ENVIRONMENT=demo`, `FISCAL_ISSUE_SINCE`).
5. `5`: deploy όλων των functions και έλεγχοι.
6. `6`: αρχείο cron (`fiscal-cron.sql`), το τρέχεις στο SQL editor και το σβήνεις.

> Το DEMO και το LIVE προφίλ αποθηκεύονται ξεχωριστά στον φάκελο `.aura-setup/` (βάλε το στο `.gitignore`). Τα **secrets** δεν γράφονται ποτέ σε αρχείο.

Επιπλέον secrets για τη Viva Fiscal που χρειάζεται ο κώδικας (τα ζητά το script μέσω προφίλ): `FISCAL_ENVIRONMENT`, `FISCAL_MERCHANT_VAT`,
`FISCAL_SERIES`, `FISCAL_SALE_ACCEPTED_FT_STATES`, `FISCAL_SALE_RECEIPT_CASE`, `FISCAL_INVOICE_RECEIPT_CASE`, `FISCAL_PAY_ITEM_CASE`,
`FISCAL_VAT_RATE_<ΠΡΟΪΟΝ>`, `FISCAL_CHARGE_CASE_<ΠΡΟΪΟΝ>` (ΠΡΟΪΟΝ = SUBSCRIPTION, RENEWAL, UPGRADE, BOOK, SEMINAR), `FISCAL_CRON_SECRET`,
`FISCAL_ISSUE_SINCE`, και για το email `FISCAL_ISSUER_LEGAL_NAME`, `FISCAL_ISSUER_ADDRESS`, `FISCAL_ISSUER_TAX_OFFICE`.

> Σημείωση για την ανάπτυξη: το `scripts/apply-phase4-patches.py` διορθώνει και ένα **σφάλμα** του `fiscal-issue-sale` (το token provider περνιόταν
> λάθος, οπότε η αυθεντικοποίηση προς τη Viva Fiscal δεν μπορούσε να πετύχει), και κάνει τη λογική απόδειξη/τιμολόγιο να επιλέγει το σωστό ftReceiptCase.

---

## 7. Δοκιμή στο DEMO (πριν από οτιδήποτε LIVE)

1. Βεβαιώσου ότι είναι ενεργό το DEMO (`viva-setup.sh --status`) και ότι ο demo λογαριασμός Viva έχει ενεργή Viva Fiscal (ζήτα το από τη Viva).
2. Κάνε μια αγορά βιβλίου με **απόδειξη** και μια με **τιμολόγιο** (με έγκυρο δοκιμαστικό ΑΦΜ). Πλήρωσε με τις demo κάρτες της Viva
   (developer.viva.com → Test cards).
3. Μέσα σε ~1–2 λεπτά (cron) δες στο **Admin → Fiscal Control Center**: έγγραφο σε κατάσταση `signed`, με ID και ένδειξη διαβίβασης.
   Αν μείνει `pending`/`rejected`/`unknown`, δες το audit log και το μήνυμα σφάλματος της Viva.
4. Έλεγξε το email (βλ. `EMAIL_RECEIPTS.md`).
5. Έλεγξε με τη Viva ότι το DEMO παραστατικό πήγε στο δοκιμαστικό περιβάλλον της ΑΑΔΕ και ότι το ftReceiptCase/ChargeItemCase/PayItemCase που
   έβαλες δίνει το σωστό είδος (11.1/11.2/1.1/2.1) στην απάντηση.

Κανένα DEMO παραστατικό δεν έχει φορολογική ισχύ. Το email του DEMO φέρει σχετική ένδειξη όταν περνά από το κανάλι myDATA· στη Viva Fiscal path το
περιβάλλον είναι ανεξάρτητο (δοκιμές μόνο με δικές σου πληρωμές).

---

## 8. Αποφάσεις που πρέπει να πάρεις με τον λογιστή (πριν το LIVE)

1. Για κάθε προϊόν (συνδρομή, ανανέωση, αναβάθμιση, βιβλίο, σεμινάριο): αγαθό ή υπηρεσία; συντελεστής ΦΠΑ ή απαλλαγή; (το `FISCAL_VAT_RATE_*` και το `FISCAL_CHARGE_CASE_*`).
2. Οι τιμές είναι με ή χωρίς ΦΠΑ; (ο κώδικας υποθέτει **με ΦΠΑ** και χωρίζει καθαρό/ΦΠΑ).
3. Τα μεταφορικά του βιβλίου: ποιος ΦΠΑ τους αναλογεί; (σήμερα το σύνολο παραγγελίας περιλαμβάνει τα μεταφορικά σε μία γραμμή).
4. Σειρά παραστατικών και αρίθμηση (το `FISCAL_SERIES`).
5. Πιστωτικά παραστατικά/ακυρώσεις/επιστροφές: διαδικασία και ποιος τα εκδίδει.
6. Τιμολόγια προς εταιρείες: ποια είδη (1.1, 2.1, άλλα) και ποια στοιχεία πελάτη είναι υποχρεωτικά για εσάς.
7. Ισχύει για τη δραστηριότητά σας η έκδοση μέσω παρόχου; (η Viva Fiscal καλύπτει online πωλήσεις· επιβεβαίωσέ το με τη Viva και τον λογιστή).

**Μην περάσεις στο LIVE αν δεν έχουν απαντηθεί.**

---

## 9. Εναλλακτική: απευθείας myDATA (δικά σου κλειδιά)

Μόνο αν ο λογιστής σου το ζητήσει. Βήματα της ΑΑΔΕ (επίσημη σελίδα myDATA, ενότητα REST API):

1. **DEMO**: εγγραφή στο δοκιμαστικό περιβάλλον myDATA (φόρμα εγγραφής, δίνει `aade-user-id` και `ocp-apim-subscription-key` για `mydataapidev.aade.gr`).
2. **LIVE**: στην πύλη myDATA με κωδικούς TAXISnet → «Εγγραφή στο myDATA REST API» → δημιουργία χρήστη και κλειδιού για `mydatapi.aade.gr/myDATA`.
3. Στο Admin → Connections & APIs → AADE myDATA: βάλε τα DEMO κλειδιά (write-only), πάτα **Test connection**, συμπλήρωσε στοιχεία εκδότη και κανόνες
   (τύπος παραστατικού, ΦΠΑ, χαρακτηρισμός εσόδων, τρόπος πληρωμής), επιβεβαίωσε κάθε κανόνα, όρισε `issue_since`, και επίλεξε κανάλι `mydata`.
4. Για LIVE: ίδια διαδικασία με τα LIVE κλειδιά, και **δύο** χωριστά βήματα (Enable LIVE, Switch to LIVE) με πληκτρολόγηση επιβεβαίωσης.

Σημειώσεις: το XML δεν έχει γίνει ποτέ αποδεκτό από την ΑΑΔΕ· η πρώτη επιτυχημένη αποστολή στο DEMO είναι το πραγματικό τεστ. Το αν επιτρέπεται η έκδοση
αποδείξεων λιανικής για online πληρωμές με κάρτα απευθείας από ERP (και με ποιες υπογραφές πληρωμής) είναι ερώτηση προς τον λογιστή.

---

## 10. Μετάβαση σε LIVE: λίστα ελέγχου

- [ ] Ο λογιστής επιβεβαίωσε τα της §8.
- [ ] Η Viva ενεργοποίησε Viva Fiscal (AllowFiscalization) στον **παραγωγικό** λογαριασμό και έχει σταλεί η Αρχική Απόδειξη.
- [ ] Έγιναν η εξουσιοδότηση gov.gr και η δήλωση παρόχου στην ΑΑΔΕ (§4.1).
- [ ] Όλα τα DEMO τεστ πέρασαν (απόδειξη, τιμολόγιο, email, επαναποστολή).
- [ ] Domain επαληθευμένο στη Resend και δοκιμαστικό email έφτασε σε διεύθυνση εκτός του λογαριασμού Resend.
- [ ] `viva-setup.sh` → «1 → live» (αποθήκευση παραγωγικών credentials), «2 → live» (προφίλ), «3 → live» (πληκτρολογείς `LIVE` και `ACCOUNTANT-CONFIRMED`).
- [ ] Μία πραγματική μικρή πληρωμή και έλεγχος σε Viva + ΑΑΔΕ (myDATA πύλη) ότι εμφανίστηκε το παραστατικό.
- [ ] Δες το Admin: κατάσταση `signed`, email `sent`.

Για να σταματήσεις άμεσα: `viva-setup.sh` → «3 → demo», και `select cron.unschedule('fiscal-sweep');` στο SQL editor.

---

## 11. Συχνά προβλήματα

| Σύμπτωμα | Πιθανή αιτία | Τι κάνεις |
|---|---|---|
| Πληρωμή ΟΚ, δεν δημιουργείται παραστατικό | Δεν τρέχει το `fiscal-sweep` ή λείπει `FISCAL_ISSUE_SINCE` | Μενού 6 του script, `--status` |
| Έγγραφο `rejected` | Η Viva/ΑΑΔΕ απέρριψαν τα στοιχεία (ΦΠΑ, case code) | Μήνυμα στο audit log· διόρθωσε προφίλ, μετά «reset rejected» |
| `unknown` / `unverified` | Η Viva δεν απάντησε καθαρά | Μην το ξαναστείλεις· δες το reconciliation στο Admin |
| `environment_mismatch` | Πληρωμή sandbox ενώ ενεργό LIVE (ή αντίστροφα) | Ταίριαξε `VIVA_ENV` με `FISCAL_ENVIRONMENT` (το script τα ορίζει μαζί) |
| `customer_incomplete` (409) | Τιμολόγιο χωρίς πλήρη στοιχεία | Η παραγγελία δεν θα έπρεπε να δημιουργηθεί· έλεγξε τη στήλη `invoice_*` |
| Δεν έρχεται email | Βλ. `EMAIL_RECEIPTS.md` | |

---

## 12. Πηγές (επίσημες)

* Viva: https://developer.viva.com/viva-fiscalisation/greece · /greece/fiscalisation_for_online_sales/ · /greece/samples/ · /greece/faq · /chargeitemcase · /payitemcase · /receiptcase
* ΑΑΔΕ myDATA API (ERP) v2.0.2: https://www.aade.gr/sites/default/files/2026-09/myDATA%20API%20Documentation%20v2.0.2_official_erp_1.pdf
* ΑΑΔΕ myDATA API (Πάροχοι) v2.0.2: https://www.aade.gr/sites/default/files/2026-09/myDATA%20API%20Documentation_Providers_v2%200%202_official_0.pdf
* Resend (domain επαλήθευση, περιορισμοί resend.dev): https://resend.com/docs/knowledge-base/403-error-resend-dev-domain
