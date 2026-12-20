import type { Locale } from "./config";

export const messages = {
  en: {
    brand: "AgriCredit Pro",
    continue: "Continue",
    signOut: "Sign out",
    loadingAccount: "Checking your AgriCredit Pro account...",
    applicationTitle: "Organisation application",
    applicationPending:
      "Your organisation application is awaiting review by an AgriCredit Pro platform administrator.",
    applicationApproved:
      "Your organisation application has been approved. You can open the organisation workspace.",
    applicationRejected:
      "Your organisation application was not approved. You can submit a new application.",
    applicationNone:
      "No organisation application was found for this account.",
    openWorkspace: "Open organisation workspace",
    submitNewApplication: "Submit a new application",
    accessRequestTitle: "Organisation access request",
    accessRequestPending:
      "Your request to join an organisation is awaiting administrator approval.",
    accessRequestNone:
      "No pending organisation access request was found.",
    onboardingTitle: "Choose how to continue",
    onboardingBody:
      "Create an organisation application, request access to an existing organisation, or register an independent farmer account.",
    createOrganisation: "Apply to create an organisation",
    joinOrganisation: "Request organisation access",
    farmerPortalTitle: "Farmer portal",
    farmerPortalBody:
      "Manage your independent farmer profile, lender links, loans and Credit Passport.",
    platformTitle: "Platform administration",
    platformBody:
      "Review organisation applications. Lender financial and underwriting records are not shown here.",
    pendingApplications: "Pending applications",
    noPendingApplications: "There are no pending organisation applications.",
    approve: "Approve",
    reject: "Reject",
    proposedName: "Organisation name",
    proposedSlug: "Slug",
    proposedCountry: "Country",
    applicant: "Applicant",
    submitted: "Submitted",
    reviewFailed: "Unable to review this application. Please try again.",
    reviewSucceeded: "The application review was saved.",
    consentScopes: "Consent scopes",
    loanDetails: "Loan details",
    applicationStatus: "Application status",
  },
  sw: {
    brand: "AgriCredit Pro",
    continue: "Endelea",
    signOut: "Toka",
    loadingAccount: "Inakagua akaunti yako ya AgriCredit Pro...",
    applicationTitle: "Ombi la shirika",
    applicationPending:
      "Ombi lako la shirika linasubiri ukaguzi wa msimamizi wa jukwaa la AgriCredit Pro.",
    applicationApproved:
      "Ombi lako la shirika limeidhinishwa. Unaweza kufungua eneo la kazi la shirika.",
    applicationRejected:
      "Ombi lako la shirika halikuidhinishwa. Unaweza kuwasilisha ombi jipya.",
    applicationNone: "Hakuna ombi la shirika lililopatikana kwa akaunti hii.",
    openWorkspace: "Fungua eneo la kazi la shirika",
    submitNewApplication: "Wasilisha ombi jipya",
    accessRequestTitle: "Ombi la kujiunga na shirika",
    accessRequestPending:
      "Ombi lako la kujiunga na shirika linasubiri idhini ya msimamizi.",
    accessRequestNone: "Hakuna ombi la kujiunga linalosubiri.",
    onboardingTitle: "Chagua jinsi ya kuendelea",
    onboardingBody:
      "Wasilisha ombi la kuunda shirika, omba kujiunga na shirika lililopo, au sajili akaunti huru ya mkulima.",
    createOrganisation: "Omba kuunda shirika",
    joinOrganisation: "Omba kujiunga na shirika",
    farmerPortalTitle: "Tovuti ya mkulima",
    farmerPortalBody:
      "Simamia wasifu wako huru wa mkulima, viungo vya wakopeshaji, mikopo na Pasipoti ya Mkopo.",
    platformTitle: "Usimamizi wa jukwaa",
    platformBody:
      "Kagua maombi ya mashirika. Rekodi za kifedha na tathmini ya mikopo za wakopeshaji hazionyeshwi hapa.",
    pendingApplications: "Maombi yanayosubiri",
    noPendingApplications: "Hakuna maombi ya mashirika yanayosubiri.",
    approve: "Idhinisha",
    reject: "Kataa",
    proposedName: "Jina la shirika",
    proposedSlug: "Kitambulisho",
    proposedCountry: "Nchi",
    applicant: "Mwombaji",
    submitted: "Imewasilishwa",
    reviewFailed: "Imeshindikana kukagua ombi hili. Tafadhali jaribu tena.",
    reviewSucceeded: "Ukaguzi wa ombi umehifadhiwa.",
    consentScopes: "Ruhusa za idhini",
    loanDetails: "Maelezo ya mkopo",
    applicationStatus: "Hali ya ombi",
  },
} as const;

export type MessageKey = keyof typeof messages.en;

export function getMessages(locale: Locale) {
  return messages[locale] ?? messages.en;
}
