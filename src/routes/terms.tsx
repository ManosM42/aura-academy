import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import Footer from "@/components/aura/Footer";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "AURA — Terms of Service & Privacy Policy" },
      {
        name: "description",
        content:
          "Terms of Service, payments, subscriptions, consumer rights and Privacy Policy for AURA Hair Method Academy.",
      },
    ],
  }),
  component: TermsPage,
});

const fadeInUp = {
  initial: { opacity: 0, y: 30 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] },
};

const sections = [
  {
    id: "operator",
    title: "1. WHO OPERATES AURA & HOW THESE TERMS APPLY",
    paragraphs: [
      "AURA — Hair Method Academy (\"AURA\", \"we\", \"us\" or \"our\") is an online educational platform for barbering and hair-method education. These Terms govern access to the website, account, courses, videos, learning materials, community features, assessments, certificates, seminars, digital products and any physical products offered through the platform.",
      "The contracting seller and data controller must be identified before the platform is offered to customers. Operator's legal name: [INSERT FULL LEGAL NAME]. Legal form: [INSERT LEGAL FORM]. Registered business address: [INSERT FULL ADDRESS]. Greek tax identification number (Α.Φ.Μ.): [INSERT VAT/TAX NUMBER]. VAT number / VIES status, where applicable: [INSERT]. Contact email: [INSERT MONITORED LEGAL CONTACT EMAIL]. Telephone: [INSERT, IF APPLICABLE].",
      "AURA is a trading name/platform name and does not, by itself, identify the legal person or business responsible for a transaction. The legal seller shown at checkout and on the applicable receipt or invoice is the contracting party. Do not rely on this page as complete legal identification until every bracketed operator field has been completed and verified.",
      "By creating an account, placing an order, starting a subscription or using paid services, you agree to the version of these Terms displayed at the time of the relevant transaction. Mandatory consumer rights under applicable law always prevail over any conflicting provision in these Terms.",
    ],
  },
  {
    id: "eligibility",
    title: "2. ELIGIBILITY, ACCOUNTS & ACCOUNT SECURITY",
    paragraphs: [
      "You must provide accurate, current and complete registration and checkout information and keep it updated. You are responsible for activity carried out through your account and for keeping your password and authentication details confidential. Notify us promptly if you suspect unauthorised access.",
      "Accounts and paid access are personal and may not be sold, rented, shared or transferred. A single account is intended for use by one named individual only. You must not share credentials, permit another person to stream lessons through your account, or make simultaneous access available to people in different locations.",
      "AURA may use proportionate technical security signals, such as concurrent sessions, device changes, unusual login frequency and geographically inconsistent access, to identify suspected credential sharing or account compromise. An indication such as logins from several cities is a security signal, not conclusive proof by itself: IP geolocation can be inaccurate and VPNs, mobile networks or travel can produce misleading results. AURA may request verification, revoke active sessions or temporarily restrict access while it investigates. Permanent suspension or termination will be based on a reasonable assessment, proportionate to the conduct and subject to any applicable notice, review and mandatory consumer rights.",
      "A security suspension for suspected account sharing does not automatically cancel a subscription, reverse a payment, cancel a tax document or create a right to retain money that must legally be refunded. Where a substantiated material breach justifies termination, AURA may deny discretionary compensation to the extent permitted by law, but will not exclude mandatory consumer remedies or rights arising from AURA's own failure to provide the purchased service.",
      "If you are under the age at which you may independently consent to the relevant online service under the law applicable to you, you may use paid services only with the involvement and valid authorisation of a parent or legal guardian. AURA is not designed to knowingly collect children's personal data without an appropriate legal basis and safeguards.",
    ],
  },
  {
    id: "services",
    title: "3. EDUCATIONAL SERVICES & PLATFORM AVAILABILITY",
    paragraphs: [
      "AURA provides educational material and learning tools. Unless a specific product description expressly says otherwise, AURA does not provide an accredited school qualification, professional licence, guaranteed employment, guaranteed income, guaranteed business results or a guarantee that a student will achieve a particular haircutting or examination result.",
      "Course contents, instructors, learning paths, seminar dates, platform features and availability may be updated to improve the service. We will not make a material change to a paid service in a way that removes the essential benefit already purchased without a lawful reason or an appropriate remedy.",
      "We aim to keep the platform available and secure, but uninterrupted access cannot be guaranteed. Maintenance, outages, internet connectivity, third-party hosting, payment providers and events outside our reasonable control may temporarily affect availability. Where required by law, you retain remedies for a failure to provide the digital service in conformity with the contract.",
      "Unless expressly stated in a product description, access to a course or digital product is for the access period and account specified at purchase. A subscription and a one-time course purchase are different products and have different renewal and access rules.",
    ],
  },
  {
    id: "ip",
    title: "4. EDUCATIONAL CONTENT & INTELLECTUAL PROPERTY",
    paragraphs: [
      "All AURA materials, including video lessons, recorded seminars, geometric techniques and method explanations, diagrams, illustrations, photographs, written materials, downloadable assets, templates, branding, logos, visual designs, software, assessment materials and evaluation frameworks, are protected by copyright, trademark and other intellectual-property laws. They are owned by AURA — Hair Method or used under permission or licence by AURA. All rights not expressly granted to you are reserved.",
      "Your purchase or subscription grants you a limited, personal, non-exclusive, non-transferable, revocable licence to access and use the relevant materials for your own lawful educational purposes during the applicable access period. It does not transfer ownership or grant commercial redistribution, sublicensing or public-performance rights.",
      "You must not, without our prior written permission: record, screen-capture or reproduce protected lessons or seminars where prohibited by the product rules; download, copy, publish, upload, sell, sublicense, distribute or publicly display protected materials; share login credentials or provide access to another person; remove copyright, watermark or attribution notices; create or distribute a competing course by copying substantial protected expression or course materials; reverse engineer or interfere with platform software except to the extent such restriction is prohibited by mandatory law.",
      "Unauthorised recording, distribution, account sharing or other infringement may result in proportionate suspension or termination of access, preservation of relevant evidence and legal action. Any suspension or termination is subject to applicable consumer law and does not remove remedies that cannot legally be excluded. No blanket forfeiture of a consumer's statutory refund or withdrawal rights is created by this section.",
      "The name AURA, AURA Hair Method, logos, marks and associated visual identity may not be used in a way that suggests endorsement, affiliation or authorisation without written permission. Nothing in these Terms restricts lawful use of unprotected ideas, methods, facts or techniques, or rights that cannot be waived under applicable law.",
    ],
  },
  {
    id: "user-content",
    title: "5. STUDENT SUBMISSIONS, PHOTOS, VIDEOS & FEEDBACK",
    paragraphs: [
      "You retain ownership of photographs, videos, assignments, comments and other materials that you create and submit (\"User Content\"), subject to rights belonging to other people appearing in or contributing to that material.",
      "You grant AURA a limited, non-exclusive licence to host, store, reproduce and display User Content only as reasonably necessary to operate the service, provide feedback, assess assignments, issue certificates, provide support, maintain security and comply with law. This licence ends when the relevant purpose ends, subject to lawful retention, backups and dispute records.",
      "AURA will not use identifiable student photographs, videos, testimonials or assignments in public marketing, advertising or promotional material unless it has obtained a separate, valid permission where required. You must have the necessary rights and permissions for any person, image, music or other third-party material included in your submission.",
      "Do not upload confidential information, payment-card details, government identity documents or personal data about another person unless the platform specifically requests it and you are legally entitled to provide it.",
    ],
  },
  {
    id: "orders",
    title: "6. PRICES, ORDERS & PAYMENT AUTHORISATION",
    paragraphs: [
      "The price, currency, billing interval, included features, access period, applicable taxes and any delivery charge will be shown before you submit an order. The checkout summary and order confirmation form part of the contract. If a price or description contains an obvious technical error, we will contact you before processing or fulfilling the affected order and provide any remedy required by law.",
      "Payments may be processed by Viva.com and, where expressly offered at checkout, another payment service provider such as Stripe. The provider shown during checkout processes the payment under its own terms and privacy information. AURA receives payment-related information such as transaction references, status, amount, currency and limited card metadata; AURA does not intend to store full card numbers or card security codes on its own systems.",
      "By submitting a payment, you authorise the selected payment provider to process the transaction and, for a recurring subscription, to charge the displayed recurring amount at the displayed interval until the subscription is cancelled or otherwise ends. Payment authorisation does not waive statutory rights to dispute an unauthorised or incorrectly executed payment.",
      "An order is accepted when AURA or its payment/ordering system confirms acceptance. A payment-provider authorisation, pending transaction or browser redirect alone may not mean that an order has been successfully completed. If a payment is pending, declined, reversed or duplicated, contact us using the legal contact details above and include the order reference; never send full card details by email.",
      "Viva.com may act as the payment acquirer or payment-service provider for the transaction and may apply its own authentication, fraud-screening, strong customer authentication, settlement, refund and dispute procedures. The precise role of Viva.com and any other provider depends on the payment method and merchant configuration in use. AURA does not promise that every payment method, country, currency or card type will be supported.",
      "If you believe a payment is unauthorised, duplicated or incorrectly executed, notify your bank or payment provider and AURA promptly. A chargeback or payment dispute is handled separately from a subscription cancellation and from any required fiscal correction. AURA may provide the provider or bank with proportionate transaction, delivery, account-access and communication evidence to respond to a legitimate dispute.",
      "Prices and tax treatment may differ depending on the product, customer status, billing address, place of supply and applicable law. Any VAT or other tax shown at checkout is determined for the specific transaction and is not a promise that the same rate applies to every customer or country.",
    ],
  },
  {
    id: "subscriptions",
    title: "7. SUBSCRIPTIONS, AUTOMATIC RENEWAL & PLAN CHANGES",
    paragraphs: [
      "If you purchase a subscription, the checkout page will identify the plan, price, billing interval, any introductory or promotional period and renewal terms before payment. Unless the checkout expressly states otherwise, a subscription renews automatically for successive billing periods at the then-applicable disclosed price until cancelled.",
      "You may request cancellation through the account's Stop Plan function, where available, or by contacting us. A successful cancellation request stops future renewals; it does not, by itself, reverse a payment already collected, create a refund or cancel a tax document already issued.",
      "The existing Stop Plan flow is intended to schedule cancellation at the end of the current paid period. Where that flow confirms a scheduled cancellation, access normally remains available until the displayed paid-through date and no further renewal should be collected for that subscription. If the displayed status or provider confirmation differs, contact support promptly. Cancellation is not effective merely because a user closes the browser or deletes the app.",
      "Plan upgrades, downgrades, billing-date changes, prorations and promotional prices will be handled as described at the point of change. We will disclose any immediate charge or change to the next renewal amount before you confirm it.",
      "If a recurring payment fails, access may be restricted after reasonable notice or a reasonable opportunity to update payment details, subject to applicable law and the terms displayed for the plan. We may suspend a subscription for fraud, chargeback abuse or material breach, but will act proportionately and preserve mandatory consumer rights.",
    ],
  },
  {
    id: "withdrawal-refunds",
    title: "8. CANCELLATIONS, WITHDRAWAL RIGHTS & REFUNDS",
    paragraphs: [
      "Cancelling a subscription, exercising a statutory right of withdrawal, requesting a refund, disputing a card payment and correcting or cancelling a tax document are separate processes. One does not automatically perform the others.",
      "If you are a consumer in the European Union or another jurisdiction with mandatory distance-selling rights, you may have a 14-day right to withdraw from certain distance contracts. The applicable start date and exceptions depend on whether the purchase is a service, digital content, a physical good or an event-related service and on the law applicable to the transaction.",
      "AURA's courses, recorded lessons, streaming videos, downloadable learning files and other electronically supplied educational materials may constitute digital content not supplied on a tangible medium. For a paid digital-content contract, the statutory 14-day withdrawal right is excluded only if and when all applicable legal conditions have been satisfied: before access or streaming begins, the consumer gives prior, express and active consent to immediate supply; the consumer separately acknowledges that the right of withdrawal will be lost once supply begins; and AURA sends the legally required confirmation of the contract and that consent/acknowledgement on a durable medium (for example, an email). A pre-ticked box, a general acceptance of these Terms, payment alone, account creation alone or merely making a course visible in the account is not a substitute for the required express consent and acknowledgement.",
      "Where those conditions are validly completed and supply of the relevant digital content has begun, the consumer has no statutory 14-day right to withdraw from that digital-content contract merely because the consumer later changes their mind, does not watch the lessons, watches only part of them, or decides that the course is not suitable. In that limited situation, AURA will not provide a change-of-mind refund, without prejudice to any mandatory remedy for digital content or services that are not supplied, are defective, are not in conformity with the contract, or where a refund is otherwise required by applicable law.",
      "The immediate-access consent must be obtained through a separate, unticked checkout control immediately before the order is placed, with wording substantially equivalent to: “I expressly request and consent to immediate access to the digital content and acknowledge that, once supply/streaming begins, I lose my 14-day right of withdrawal for that digital content.” The consumer must be able to complete a purchase without this consent only where AURA is prepared to delay supply until the withdrawal period expires. AURA must retain evidence of the wording/version shown, the affirmative action, the date and time, the relevant order and the start of supply, and must send confirmation on a durable medium. This Terms clause alone does not create or prove that consent.",
      "Where the purchased product is a subscription that provides continuing digital services or a combination of digital content and services, or where the contract is legally characterised as a service rather than digital content, different rules may apply. The digital-content exception must not be applied automatically to every subscription, live seminar, coaching service, physical book or other product. For a service contract, the applicable rules generally require a prior express request to begin during the withdrawal period and the required acknowledgement; the right is lost on full performance only where the statutory conditions are met. If withdrawal is exercised after a valid request for early performance but before full performance, a proportionate amount may be payable only where the law permits.",
      "For the avoidance of doubt, activation of an account or granting technical access is not, by itself, sufficient evidence that the consumer validly waived a withdrawal right. AURA will apply the digital-content exception only to the specific digital content and order for which the required consent, acknowledgement and durable-medium confirmation can be demonstrated.",
      "For services, any loss or reduction of the withdrawal right depends on the service having been fully performed and the legally required prior express request and acknowledgement. Where a consumer withdraws after expressly requesting early performance, a proportionate amount may be payable for the part of the service supplied before withdrawal, where the law permits.",
      "For physical goods, including any printed book offered by AURA, statutory withdrawal and conformity rights apply unless a specific legal exception applies. Where the right applies, the consumer generally has 14 days from physical receipt to notify withdrawal and a further 14 days to return the goods. Return costs may be borne by the consumer only where the required prior information has been provided and applicable law permits it. Faulty, damaged, misdescribed or non-conforming goods retain the remedies provided by law.",
      "Subject to the valid digital-content exception described above, AURA does not offer discretionary refunds for a consumer's change of mind after the consumer has validly consented to immediate supply, acknowledged the loss of the withdrawal right and received the required confirmation, once supply has begun. This no-change-of-mind-refund rule applies only to the relevant digital-content purchase and does not apply where the statutory conditions were not met or where a refund, price reduction, repair, replacement, withdrawal or other remedy is mandatory because of non-delivery, non-conformity, defect, unauthorised payment, AURA's material breach or another non-excludable legal right.",
      "Cancelling a recurring subscription through Stop Plan prevents future renewals in accordance with the displayed cancellation date; it is not itself a refund of a correctly charged current billing period. Any refund request for a current or previous period will be assessed separately under the applicable contract and mandatory law. AURA will not describe a subscription cancellation as a waiver of consumer rights.",
      "Where a refund is due, it will normally be made using the original payment method unless the consumer expressly agrees otherwise, and within the period required by law. A payment-provider refund may take additional processing time to appear on the customer's statement.",
      "A refund is not the same as a credit note or cancellation of an invoice. AURA will issue or transmit any required corrective accounting or tax document separately, in accordance with applicable tax rules. We will not delete or silently alter an issued fiscal document where the law requires a linked cancellation or corrective document.",
    ],
  },
  {
    id: "seminars",
    title: "9. LIVE SEMINARS, EVENTS & BOOKINGS",
    paragraphs: [
      "Seminar and event listings will state the format (in-person, live online or recorded), date, time zone, duration, location or access method, price and any material participation requirements. You are responsible for checking these details before purchase.",
      "For online events, access instructions may be sent to the email address associated with your account. You must not share a personal access link or record, rebroadcast or redistribute the event without permission. For in-person events, venue rules and reasonable safety instructions apply.",
      "If AURA must cancel or materially reschedule an event, we will notify affected purchasers and offer the remedy required by law, which may include a replacement date or refund. If you cannot attend, any transfer, credit or refund will depend on the event terms shown at purchase and mandatory consumer rights.",
      "Where a seminar is a service or an event with a specific date, the statutory withdrawal exceptions may differ from those applying to an ordinary online course. We will not assume that every seminar ticket is automatically non-refundable.",
    ],
  },
  {
    id: "tax",
    title: "10. TAXES, RECEIPTS, INVOICES & MYDATA",
    paragraphs: [
      "AURA will issue the legally appropriate retail receipt, service receipt, invoice or other accounting document for a transaction, as required by the seller's establishment, the nature of the supply, the customer's status and applicable tax law. The document may be delivered electronically to the email address supplied at checkout or made available through another lawful channel.",
      "For Greek transactions, AURA's accounting and tax reporting will be handled under the applicable Greek rules, including the applicable requirements for issuing and transmitting data to the Independent Authority for Public Revenue (ΑΑΔΕ) and its myDATA platform. The type of document, VAT treatment, classification, cancellation or credit document and transmission deadline depend on the actual transaction and current law.",
      "A successful card payment, a payment-provider confirmation, an email receipt or a myDATA transmission acknowledgement are not interchangeable. A payment confirmation proves a payment event; a tax document records the supply for accounting/tax purposes; a myDATA transmission is a separate reporting step. AURA will not describe a payment confirmation as a tax invoice or claim that a document has been transmitted unless the relevant system confirms that event.",
      "If a document contains an error, contact us promptly with the order reference and the correction required. Depending on the applicable rules, the correction may require a cancellation, linked credit note, replacement document or other formal procedure. A customer request cannot require AURA to issue a document type or VAT treatment that is not legally appropriate.",
      "Business customers must provide accurate legal name, billing address, tax identification number, VAT number and any other required business details before the document is issued. Where a VAT number is relevant to an intra-EU B2B transaction, AURA may validate it through the appropriate official system and retain evidence of the validation. A customer is responsible for the accuracy of the information supplied, without prejudice to AURA's own legal obligations.",
      "Depending on the transaction and the seller's legal and tax status, Greek documents may include the legally appropriate retail sales or service receipt, service or sales invoice, delivery or quantity document, and linked cancellation or credit document. The familiar Greek document names and myDATA classifications are not interchangeable labels that a customer may choose freely. AURA will use the document type, VAT category, exemption reason, income/expense classification and transmission procedure applicable to the actual supply and the rules in force on the issue date.",
      "A fiscal email, PDF attachment, payment receipt, provider transaction record, invoice/retail receipt and AADE/myDATA transmission result are distinct records. Email delivery failure does not by itself cancel a validly issued document; AURA may retry delivery or provide lawful access to the document. Conversely, an email saying that payment succeeded is not proof that a tax document was issued or accepted by myDATA.",
      "Where a transaction is refunded, reversed, cancelled or corrected, AURA will separately determine the payment-provider action and the required accounting/tax treatment. Depending on the facts and applicable rules, this may require a linked credit note, cancellation or other corrective record and a corresponding myDATA transmission. A refund will not automatically erase the original transaction or document, and a credit note does not itself move money back to a payment card.",
      "AURA may use payment, accounting, invoicing, electronic-document or other authorised service providers to issue, transmit, archive or deliver documents. Use of an API or software connection to myDATA does not, by itself, mean that AURA is a certified electronic-invoicing service provider. Any regulated provider status will be stated only if it has actually been obtained and is applicable.",
    ],
  },
  {
    id: "cross-border",
    title: "11. EU, CROSS-BORDER & NON-EU / THIRD-COUNTRY TRANSACTIONS",
    paragraphs: [
      "For customers in Greece, other EU Member States and countries outside the EU, the place of supply and VAT treatment depend on the exact product and transaction. AURA will assess, as applicable, whether the supply is a service, electronically supplied service, virtual or physical event admission, physical good, export, or another category; whether the customer is a consumer (B2C) or a taxable business (B2B); and where the customer and supplier are established or located.",
      "For qualifying B2B services within the EU, the general place-of-supply rule may place taxation where the business customer is established and may require reverse-charge treatment. This is not automatic for every service: exceptions, customer status, VAT identification and evidence requirements may apply.",
      "For B2C services, the general rule may place taxation where the supplier is established, but special rules apply to, among other things, electronically supplied services and virtual events. The EU VAT One Stop Shop (OSS) may be relevant to certain cross-border B2C supplies. Thresholds, elections, registration and reporting obligations are determined by law and by the actual nature of the supply; this page does not promise that a particular threshold or scheme applies to every AURA product.",
      "Physical goods shipped across EU borders or exported outside the EU may be subject to destination VAT, export evidence requirements, customs declarations, import VAT, duties and local charges. For deliveries to non-EU countries, the customer may be the importer of record and may be responsible for customs duties, import taxes and clearance charges unless the checkout or applicable law states otherwise.",
      "For services supplied to customers outside the EU, the place-of-supply and any use-and-enjoyment, withholding, local tax, registration or consumer-law rules must be assessed for the relevant country and service. AURA does not guarantee that a purchase is tax-free merely because the customer is outside the EU.",
      "For cross-border B2C sales of qualifying electronically supplied services, the applicable consumer-location evidence, VAT rate and any Union or non-Union OSS reporting route will be determined under the rules applicable to the supplier and supply. AURA will not assume that every online lesson, live human-delivered seminar, downloadable file or subscription has the same VAT classification.",
      "For qualifying intra-Community supplies of goods or services to taxable persons, AURA may require and verify the customer's VAT identification number and retain appropriate evidence of business status and transport or place of supply. A missing, invalid or unverified VAT number may affect whether a B2B exemption or reverse-charge treatment is available. The customer must not provide another person's VAT number or false business details.",
      "For exports of physical goods, any zero-rating or exemption is conditional on satisfying the applicable statutory requirements and retaining the required customs/export evidence. For imports into a destination country, import VAT, customs duties, brokerage and handling charges may be payable by the importer under the selected delivery terms. AURA will disclose charges it is legally required to disclose before purchase.",
      "The final tax treatment and any VAT amount shown at checkout or on the fiscal document will be determined transaction by transaction. If local law gives you mandatory consumer rights, those rights apply notwithstanding the governing-law clause below.",
    ],
  },
  {
    id: "conduct",
    title: "12. ACCEPTABLE USE & COMMUNITY RULES",
    paragraphs: [
      "You must use AURA lawfully and respectfully. You must not harass, threaten, discriminate against, impersonate or defame another person; upload unlawful, infringing or harmful content; attempt unauthorised access; disrupt the platform; distribute malware or spam; scrape or harvest personal data; manipulate assessments or certificates; or use the service to commit fraud.",
      "We may investigate credible reports of misuse and take proportionate action, including removing content, restricting features or suspending an account. Where practicable, we will explain the reason and provide a way to challenge an action. We may preserve information where necessary to protect users, investigate security incidents or comply with law.",
    ],
  },
  {
    id: "privacy-controller",
    title: "13. PRIVACY NOTICE — WHO CONTROLS YOUR DATA",
    paragraphs: [
      "This section explains how personal data is processed when you visit AURA, create an account, purchase a product or subscription, attend a seminar, submit an assignment or contact us. For the purposes of the General Data Protection Regulation (EU) 2016/679 (GDPR), the controller is the legal operator identified in Section 1. The controller's full legal name, postal address and privacy contact email must be completed there before publication.",
      "AURA processes personal data in accordance with the GDPR, applicable Greek data-protection law and other applicable privacy and electronic-communications rules. Where a separate business, instructor, event organiser or provider determines its own purposes and means of processing, it may act as an independent controller and should provide its own privacy information.",
      "Privacy contact: [INSERT PRIVACY CONTACT EMAIL]. Data Protection Officer (DPO): [INSERT CONTACT DETAILS IF A DPO IS LEGALLY APPOINTED; OTHERWISE REMOVE THIS FIELD]. You may also lodge a complaint with the Hellenic Data Protection Authority (HDPA) or the supervisory authority in your habitual residence, place of work or place of the alleged infringement.",
    ],
  },
  {
    id: "privacy-data",
    title: "14. PERSONAL DATA WE MAY COLLECT & WHY",
    paragraphs: [
      "Depending on how you use AURA, we may process: account and identity data (name, email, username and telephone number where supplied or needed for account, support or delivery purposes); contact and billing details (billing address, country, business name and tax/VAT number where needed); payment-related data received from the payment provider (transaction references, payment status, card brand and limited masked card details or token identifiers, but not full card numbers or CVV/CVC); order and transaction records (product, plan, price, currency, payment status, provider transaction reference and refund status); subscription status and billing dates; learning activity (courses accessed, progress, assessments, certificates and seminar attendance); User Content (assignments, photographs and videos); support messages and correspondence; and technical/security data (IP address, device/browser information, logs, authentication events and cookie or similar identifiers).",
      "We use this information to create and administer accounts; provide courses, seminars and purchased products; process payments and subscriptions; prevent fraud and secure the platform; provide support and respond to requests; issue and maintain legally required accounting and tax records; comply with legal obligations; resolve disputes and enforce our agreements; and, where permitted, send service announcements or marketing communications.",
      "Our legal bases may include performance of a contract (GDPR Article 6(1)(b)); compliance with legal obligations (Article 6(1)(c)); legitimate interests such as platform security, fraud prevention and service improvement, balanced against your rights (Article 6(1)(f)); and consent (Article 6(1)(a)) where required, including for optional marketing or non-essential cookies. We will not treat consent as the legal basis where another basis is the appropriate one.",
      "We do not intentionally request special-category data. Please do not include health, biometric, political, religious or other sensitive information in an assignment or support message unless it is strictly necessary and a valid legal basis has been established.",
    ],
  },
  {
    id: "privacy-sharing",
    title: "15. RECIPIENTS, SERVICE PROVIDERS & INTERNATIONAL TRANSFERS",
    paragraphs: [
      "We may share the minimum necessary personal data with service providers that support the platform, such as hosting and database providers, authentication and storage providers, payment processors (including Viva.com and any alternative provider actually enabled at checkout), email-delivery providers, security/anti-abuse services, analytics providers where enabled, professional advisers, accountants, auditors, insurers and public authorities where legally required.",
      "Service providers acting as processors must be engaged under appropriate data-processing terms and may process data only on documented instructions, subject to applicable law. Payment providers may also act as independent controllers for their own payment, fraud-prevention, regulatory and compliance purposes. Their own privacy notices apply to those activities.",
      "Some providers or their support infrastructure may process data outside the European Economic Area (EEA). Where a transfer is subject to GDPR Chapter V, AURA will rely on an applicable adequacy decision or another valid transfer mechanism, such as the European Commission's Standard Contractual Clauses, together with supplementary measures where required. The exact provider list, locations and transfer mechanism should be confirmed in the platform's live vendor configuration before publication.",
      "For payment and fiscal administration, relevant data may include the customer or business name, billing address, country, tax/VAT identifier, order lines, gross/net amounts, VAT rate or exemption code, payment status, transaction identifiers, refund or chargeback references, document number, document transmission status and delivery email. Such data may be shared with Viva.com, AADE/myDATA or an authorised invoicing/fiscal provider, an email-delivery provider and professional accounting advisers to the extent necessary and lawful.",
      "Where used and configured, infrastructure and service providers may include Supabase or other database/hosting services and Resend or another transactional email service. This list describes possible categories and examples, not a representation that every named provider is currently active or receives every category of data. The live vendor register, data-processing agreements, sub-processors and transfer locations must be checked against the actual production configuration.",
      "AURA does not intentionally store full payment-card numbers or CVV/CVC security codes. Card entry and authentication are handled by the payment provider's hosted or tokenised payment components where supported. Do not send card details, passwords, one-time passcodes or secret keys to AURA by email or support message.",
      "We do not sell personal data. We do not disclose personal data to third parties for their own unrelated direct marketing purposes without a lawful basis and any consent required by law.",
    ],
  },
  {
    id: "privacy-retention",
    title: "16. DATA RETENTION, SECURITY & YOUR RIGHTS",
    paragraphs: [
      "We keep personal data only for as long as reasonably necessary for the purpose for which it was collected, including providing the service, maintaining account records, handling support, preventing fraud and resolving disputes. Accounting, tax and transaction records may need to be retained for the statutory periods required by Greek or other applicable law even after an account is closed. Security logs, backups and assignment content may have different retention periods depending on their purpose and technical lifecycle.",
      "AURA uses appropriate technical and organisational safeguards designed to protect personal data against unauthorised access, alteration, disclosure, loss or destruction. No internet transmission or storage system can be guaranteed to be completely secure. If a personal-data breach occurs, we will assess and notify the competent authority and affected individuals where and as required by law.",
      "Subject to the conditions and exceptions in the GDPR, you may request access, rectification, erasure, restriction, portability or object to processing. Where processing is based on consent, you may withdraw consent at any time; withdrawal does not affect the lawfulness of processing before withdrawal. The right to erasure is not absolute, including where records must be retained to comply with tax/accounting obligations or to establish, exercise or defend legal claims.",
      "To exercise your rights, email [INSERT PRIVACY CONTACT EMAIL] and describe your request. We may need to verify your identity. We generally respond within one month, subject to lawful extensions for complex or multiple requests. You may complain to the Hellenic Data Protection Authority at https://www.dpa.gr/ or another competent supervisory authority.",
    ],
  },
  {
    id: "cookies",
    title: "17. COOKIES, ANALYTICS & MARKETING",
    paragraphs: [
      "AURA may use strictly necessary cookies or similar technologies for authentication, account security, session management, checkout and essential platform functions. These technologies may be used without consent where permitted by applicable law.",
      "Analytics, advertising, social-media, personalisation and other non-essential cookies or similar technologies will be used only where the required prior consent has been obtained. You should be able to accept, reject and later change your optional cookie choices through the cookie-preference interface. Withdrawing consent should be as easy as giving it.",
      "The actual cookie names, providers, purposes and lifetimes depend on the scripts and services enabled on the live website. AURA must maintain a current cookie inventory and consent configuration; this Terms page does not claim that a particular analytics or advertising tool is active if it is not installed.",
      "We may send essential transactional messages, such as account security notices, order confirmations, subscription status updates and tax-document delivery messages. Marketing emails will be sent only where permitted by law, with an effective unsubscribe mechanism. Unsubscribing from marketing does not stop essential service or legal notices.",
    ],
  },
  {
    id: "third-party",
    title: "18. THIRD-PARTY LINKS & SERVICES",
    paragraphs: [
      "AURA may link to or embed third-party websites, videos, payment pages, social platforms or services. Those services are controlled by their respective providers and may apply separate terms, privacy notices, cookies and charges. AURA is not responsible for the content or privacy practices of an independent third party, except to the extent liability cannot be excluded by law.",
      "Where a third-party service is embedded or activated on AURA, we will obtain consent before setting non-essential cookies or accessing device information where required by law. Opening an external service may involve a separate contract between you and that provider.",
    ],
  },
  {
    id: "disclaimers",
    title: "19. DISCLAIMERS, LIABILITY & FORCE MAJEURE",
    paragraphs: [
      "The platform and educational materials are provided for educational purposes. To the maximum extent permitted by law, AURA does not warrant that the service will meet every individual expectation or that educational content will produce a particular commercial, professional or financial outcome. This does not limit statutory conformity, digital-content, digital-service, product-safety or consumer guarantees.",
      "Nothing in these Terms excludes or limits liability for death or personal injury caused by negligence, fraud, wilful misconduct, or any other liability that cannot lawfully be excluded or limited. For users acting as consumers, mandatory statutory rights and remedies remain unaffected.",
      "AURA is not liable for delay or failure caused by events beyond its reasonable control, such as widespread internet or infrastructure failures, natural disasters, war, public emergencies, government action or major third-party service outages, provided that we take reasonable steps to mitigate the effects. This clause does not remove rights to a refund or other remedy where required by law.",
    ],
  },
  {
    id: "termination",
    title: "20. SUSPENSION, TERMINATION & EFFECTS",
    paragraphs: [
      "You may stop using AURA and close your account by contacting us. Closing an account does not automatically cancel an active subscription unless the cancellation process confirms that the subscription has been cancelled, and does not remove records that we must retain by law.",
      "We may suspend or terminate access for a material breach, unlawful activity, security risk, fraud or non-payment, after taking account of the seriousness of the issue and any applicable notice or cure requirements. Where the breach can be remedied, we will normally give a reasonable opportunity to do so unless immediate action is necessary to protect users, the platform or our legal interests.",
      "Termination does not affect accrued payment obligations, statutory consumer rights, privacy rights, intellectual-property rights or provisions that by their nature should continue, including lawful record retention, dispute resolution and liability provisions.",
    ],
  },
  {
    id: "law",
    title: "21. GOVERNING LAW, COMPLAINTS & DISPUTES",
    paragraphs: [
      "These Terms are governed by the laws of Greece, without depriving a consumer of the protection afforded by mandatory provisions of the law of the country in which that consumer habitually resides where those provisions apply.",
      "If you have a complaint, contact us first at [INSERT CUSTOMER SUPPORT / LEGAL EMAIL] and include your order or account reference. We will make reasonable efforts to resolve the matter directly.",
      "Consumers may also use any competent consumer-protection authority, recognised alternative dispute-resolution body or court available under applicable law. Nothing in these Terms requires a consumer to bring proceedings exclusively before a court that would not have jurisdiction under mandatory consumer-protection rules. The European Commission's former Online Dispute Resolution (ODR) platform has been discontinued; do not rely on an obsolete ODR link.",
    ],
  },
  {
    id: "changes",
    title: "22. CHANGES TO THESE TERMS",
    paragraphs: [
      "We may update these Terms to reflect changes in the platform, products, payment methods, legal requirements or security practices. The updated version will show its revision date. If a change materially affects an existing paid service or your rights, we will provide notice where required and obtain any renewed consent required by law. Changes will not retroactively remove rights that have already accrued.",
      "If any provision is held invalid or unenforceable, the remaining provisions will continue to apply to the extent legally possible. A failure to enforce a provision is not a waiver of that provision.",
    ],
  },
];

function TermsPage() {
  return (
    <div className="relative min-h-screen bg-[#050505] text-zinc-100 selection:bg-zinc-200 selection:text-black">
      <main className="mx-auto max-w-4xl px-5 pt-36 pb-24 sm:px-8 sm:pt-44">
        <motion.div {...fadeInUp} className="text-center md:text-left">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-700/60 bg-zinc-950 px-3.5 py-1 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
            <span className="inline-block scale-x-110 origin-left text-[10px] font-extralight uppercase tracking-[0.4em] text-zinc-400">
              LEGAL AGREEMENT
            </span>
          </div>

          <h1 className="mt-6 text-3xl font-extrabold uppercase tracking-tight sm:text-5xl md:text-6xl">
            TERMS &{" "}
            <span className="bg-gradient-to-r from-white via-zinc-300 to-zinc-600 bg-clip-text text-transparent">
              PRIVACY POLICY
            </span>
          </h1>
          <p className="mt-4 text-xs font-extralight uppercase tracking-[0.3em] text-zinc-500">
            Last Updated: November 30, 2026
          </p>
          <p className="mt-5 max-w-3xl text-sm font-light leading-relaxed text-zinc-400">
            These terms cover AURA accounts, education, intellectual property,
            payments, subscriptions, refunds, tax documents, international
            transactions and personal-data processing. Please read them before
            purchasing or using the platform.
          </p>
        </motion.div>

        <motion.div
          {...fadeInUp}
          className="mt-12 space-y-10 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 p-6 shadow-[inset_0_1px_1px_rgba(255,255,255,0.05)] backdrop-blur-xl sm:p-10"
        >
          <div className="rounded-xl border border-amber-900/50 bg-amber-950/20 p-4 text-xs leading-relaxed text-amber-100/90">
            <strong className="mb-1 block uppercase tracking-[0.18em]">
              Publication checklist — operator details required
            </strong>
            This page contains clearly marked fields for the legal operator,
            tax details and contact addresses. Complete and verify every
            bracketed field, the live provider list, cookie inventory and
            retention schedule before making this page the final public legal
            notice. Do not publish invented company details or imply that an
            unconfigured payment, invoicing or myDATA integration is active.
          </div>

          <nav aria-label="Terms contents" className="border-b border-zinc-800 pb-8">
            <h2 className="mb-4 text-xs font-bold uppercase tracking-[0.3em] text-white">
              CONTENTS
            </h2>
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="text-xs font-light text-zinc-400 transition-colors hover:text-white"
                >
                  {section.title}
                </a>
              ))}
            </div>
          </nav>

          {sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="scroll-mt-24 space-y-3"
            >
              <h2 className="border-b border-zinc-800 pb-2 text-xs font-bold uppercase tracking-[0.3em] text-white">
                {section.title}
              </h2>
              {section.paragraphs.map((paragraph, index) => (
                <p key={index} className="text-sm font-extralight leading-relaxed text-zinc-300">
                  {paragraph}
                </p>
              ))}
            </section>
          ))}

          <section className="space-y-3 border-t border-zinc-800 pt-8">
            <h2 className="border-b border-zinc-800 pb-2 text-xs font-bold uppercase tracking-[0.3em] text-white">
              OFFICIAL LEGAL INFORMATION
            </h2>
            <p className="text-sm font-extralight leading-relaxed text-zinc-300">
              For reference, relevant official information is available from
              the{" "}
              <a
                href="https://eur-lex.europa.eu/eli/reg/2016/679/oj"
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4"
              >
                General Data Protection Regulation (GDPR)
              </a>
              , the{" "}
              <a
                href="https://taxation-customs.ec.europa.eu/taxation/vat/vat-directive/place-taxation_en"
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4"
              >
                European Commission VAT place-of-taxation guidance
              </a>
              , the{" "}
              <a
                href="https://vat-one-stop-shop.ec.europa.eu/one-stop-shop_en"
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4"
              >
                EU VAT One Stop Shop
              </a>
              , the{" "}
              <a
                href="https://www.aade.gr/mydata"
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4"
              >
                AADE myDATA portal
              </a>
              , and the{" "}
              <a
                href="https://www.gov.gr/el/sdg/consumer-rights/consumer-rights-and-guarantees/general/right-of-cancellation"
                target="_blank"
                rel="noreferrer"
                className="text-white underline underline-offset-4"
              >
                Greek consumer withdrawal guidance
              </a>
              . These links are informational and do not replace the law or
              transaction-specific professional advice.
            </p>
          </section>

          <div className="border-t border-zinc-900 pt-6 text-center">
            <Link
              to="/login"
              className="inline-block rounded-full border border-zinc-700 px-6 py-2.5 text-xs uppercase tracking-[0.3em] text-zinc-200 transition-colors hover:border-white hover:text-white"
            >
              ← Back to Sign In
            </Link>
          </div>
        </motion.div>
      </main>
      <Footer />
    </div>
  );
}
