import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Linking,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import * as Location from "expo-location";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase, supabaseConfigured } from "./src/lib/supabase";
import { resolveMobileAccountDestination } from "./src/lib/account-routing";
import {
  canDisburseLoans,
  canRecordFieldVisits,
  canRecordRepayments,
  canRegisterFarmers,
  canReviewApplications,
} from "./src/lib/permissions";
import { seenUpdatedAtForSync } from "./src/lib/offline-conflict";
import {
  applyLocalConflict,
  bindOfflineQueueOwner,
  enqueueOfflineCapture,
  keepServerConflict,
  listOfflineCaptures,
  markOfflineCaptureConflict,
  retryFailedCaptures,
  syncOfflineCaptures,
} from "./src/lib/offline-queue";
import { copyFor, formatTzs, type Locale } from "./src/i18n";

type Workspace = "login" | "platform" | "lender" | "farmer" | "onboarding";
type FarmerTab = "home" | "farms" | "loans" | "links" | "more";
type LenderTab = "home" | "farmers" | "applications" | "portfolio" | "more";

const SCOPES = [
  "PROFILE",
  "FARM_DETAILS",
  "APPLICATION_STATUS",
  "LOAN_DETAILS",
  "REPAYMENT_HISTORY",
  "CREDIT_PASSPORT",
] as const;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export default function App() {
  const { width } = useWindowDimensions();
  const tablet = width >= 768;
  const [locale, setLocale] = useState<Locale>("en");
  const copy = copyFor(locale);
  const [session, setSession] = useState<Session | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [workspace, setWorkspace] = useState<Workspace>("login");
  const [role, setRole] = useState<string | null>(null);
  const [organisationId, setOrganisationId] = useState<string | null>(null);
  const [farmerTab, setFarmerTab] = useState<FarmerTab>("home");
  const [lenderTab, setLenderTab] = useState<LenderTab>("home");
  const [authMode, setAuthMode] = useState<"signin" | "register" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [farms, setFarms] = useState<Array<Record<string, string | number | null>>>([]);
  const [crops, setCrops] = useState<Array<Record<string, string | number | null>>>([]);
  const [applications, setApplications] = useState<Array<Record<string, string | number | null>>>([]);
  const [loans, setLoans] = useState<Array<Record<string, string | number | null>>>([]);
  const [repayments, setRepayments] = useState<Array<Record<string, string | number | null>>>([]);
  const [invitations, setInvitations] = useState<Array<{ invitation_id: string; organisation_name: string }>>([]);
  const [linkedLenders, setLinkedLenders] = useState<Array<{ organisation_id: string; organisation_name: string }>>([]);
  const [farmerLinks, setFarmerLinks] = useState<Array<{ link_id: string; organisation_name: string; status: string; scopes: string[] | null }>>([]);
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; body: string; read_at: string | null }>>([]);
  const [selectedScopes, setSelectedScopes] = useState<string[]>(["PROFILE", "APPLICATION_STATUS"]);
  const [farmName, setFarmName] = useState("");
  const [region, setRegion] = useState("");
  const [district, setDistrict] = useState("");
  const [ward, setWard] = useState("");
  const [village, setVillage] = useState("");
  const [sizeHa, setSizeHa] = useState("");
  const [gps, setGps] = useState("");
  const [cropName, setCropName] = useState("Maize");
  const [season, setSeason] = useState("2027");
  const [plantingMonth, setPlantingMonth] = useState("");
  const [harvestDate, setHarvestDate] = useState("");
  const [saleDate, setSaleDate] = useState("");
  const [selectedFarmId, setSelectedFarmId] = useState("");
  const [applicationAmount, setApplicationAmount] = useState("");
  const [applicationTerm, setApplicationTerm] = useState("");
  const [applicationRate, setApplicationRate] = useState("");
  const [applicationPurpose, setApplicationPurpose] = useState("");
  const [applicationRevenue, setApplicationRevenue] = useState("");
  const [applicationExpenses, setApplicationExpenses] = useState("");
  const [selectedLender, setSelectedLender] = useState("");
  const [lenderFarmers, setLenderFarmers] = useState<Array<Record<string, string | number | null>>>([]);
  const [lenderApplications, setLenderApplications] = useState<Array<Record<string, string | number | null>>>([]);
  const [lenderLoans, setLenderLoans] = useState<Array<Record<string, string | number | null>>>([]);
  const [schedule, setSchedule] = useState<Array<Record<string, string | number | null>>>([]);
  const [members, setMembers] = useState<Array<Record<string, string | null>>>([]);
  const [entitlements, setEntitlements] = useState<Array<Record<string, string | number | boolean | null>>>([]);
  const [invoices, setInvoices] = useState<Array<Record<string, string | number | null>>>([]);
  const [reviewComment, setReviewComment] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [selectedScheduleId, setSelectedScheduleId] = useState("");
  const [visitNote, setVisitNote] = useState("");
  const [queueCount, setQueueCount] = useState(0);
  const [selectedCropId, setSelectedCropId] = useState("");
  const [actualHarvestDate, setActualHarvestDate] = useState("");
  const [actualYield, setActualYield] = useState("");
  const [actualRevenue, setActualRevenue] = useState("");
  const [actualExpenses, setActualExpenses] = useState("");
  const [newFarmerName, setNewFarmerName] = useState("");
  const [newFarmerPhone, setNewFarmerPhone] = useState("");
  const [newFarmerRegion, setNewFarmerRegion] = useState("");
  const [newFarmerDistrict, setNewFarmerDistrict] = useState("");
  const [newFarmerVillage, setNewFarmerVillage] = useState("");
  const [newFarmerSize, setNewFarmerSize] = useState("");
  const [newFarmerCrop, setNewFarmerCrop] = useState("Maize");
  const [fieldVisits, setFieldVisits] = useState<Array<Record<string, string | null>>>([]);
  const [newPassword, setNewPassword] = useState("");
  const [costSeeds, setCostSeeds] = useState("");
  const [costFertilizer, setCostFertilizer] = useState("");
  const [costPesticide, setCostPesticide] = useState("");
  const [costLabour, setCostLabour] = useState("");
  const [costMachinery, setCostMachinery] = useState("");
  const [costIrrigation, setCostIrrigation] = useState("");
  const [costTransport, setCostTransport] = useState("");
  const [costOther, setCostOther] = useState("");
  const [staffInvitations, setStaffInvitations] = useState<Array<{ invitation_id: string; organisation_name: string; role: string }>>([]);
  const [farmerPreferences, setFarmerPreferences] = useState({
    application_updates: true,
    repayment_reminders: true,
    invitation_updates: true,
  });
  const [organisationPreferences, setOrganisationPreferences] = useState({
    application_updates: true,
    repayment_reminders: true,
    subscription_notices: true,
  });
  const [organisationNotifications, setOrganisationNotifications] = useState<Array<{ id: string; title: string; body: string; read_at: string | null }>>([]);
  const [orgProfileName, setOrgProfileName] = useState("");
  const [orgProfileCountry, setOrgProfileCountry] = useState("");
  const [loanStartDate, setLoanStartDate] = useState("");
  const [planId, setPlanId] = useState("STARTER");
  const [plans, setPlans] = useState<Array<{ plan_id: string; name: string }>>([]);
  const [queueItems, setQueueItems] = useState(listOfflineCaptures());

  useEffect(() => {
    void AsyncStorage.getItem("agricredit.locale").then((stored) => {
      if (stored === "sw" || stored === "en") setLocale(stored);
    });
    void bindOfflineQueueOwner(null).then((items) => {
      setQueueItems(items);
      setQueueCount(items.length);
    });

    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (workspace === "farmer" && farmerTab !== "home") {
        setFarmerTab("home");
        return true;
      }
      if (workspace === "lender" && lenderTab !== "home") {
        setLenderTab("home");
        return true;
      }
      return false;
    });

    if (!supabaseConfigured) {
      setError(copy.missingConfig);
      setCheckingSession(false);
      return () => back.remove();
    }

    const applyAuthUrl = async (url: string | null | undefined) => {
      if (!url || !supabaseConfigured) return;
      try {
        const parsed = new URL(url);
        const code = parsed.searchParams.get("code");
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) setError("Unable to complete the sign-in link. Please try again.");
          return;
        }
        const hash = parsed.hash.startsWith("#") ? parsed.hash.slice(1) : parsed.hash;
        const hashParams = new URLSearchParams(hash);
        const accessToken = hashParams.get("access_token");
        const refreshToken = hashParams.get("refresh_token");
        if (accessToken && refreshToken) {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessionError) setError("Unable to complete the sign-in link. Please try again.");
        }
      } catch {
        setError("Unable to read the sign-in link. Please try again.");
      }
    };

    void Linking.getInitialURL().then((url) => applyAuthUrl(url));
    const linking = Linking.addEventListener("url", ({ url }) => {
      void applyAuthUrl(url);
    });

    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError("Unable to restore your session. Please sign in again.");
      setSession(data.session);
      setCheckingSession(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });

    return () => {
      back.remove();
      linking.remove();
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setWorkspace("login");
      setRole(null);
      void bindOfflineQueueOwner(null).then((items) => {
        setQueueItems(items);
        setQueueCount(items.length);
      });
      return;
    }
    void bindOfflineQueueOwner(session.user.id).then((items) => {
      setQueueItems(items);
      setQueueCount(items.length);
    });
    void loadWorkspace();
  }, [session]);

  async function changeLocale(next: Locale) {
    setLocale(next);
    await AsyncStorage.setItem("agricredit.locale", next);
  }

  async function loadWorkspace() {
    if (!session) return;
    setLoading(true);
    setError("");
    try {
      const [{ data: isPlatformAdmin }, membershipResult, farmerResult] = await Promise.all([
        supabase.rpc("is_platform_admin"),
        supabase
          .from("organisation_members")
          .select("organisation_id, role, status")
          .eq("user_id", session.user.id)
          .eq("status", "ACTIVE")
          .limit(1),
        supabase.from("farmer_accounts").select("id, full_name, phone, preferred_language").maybeSingle(),
      ]);
      let farmerAccount = farmerResult.data;
      const pendingRegistration = session.user.user_metadata?.agricredit_farmer_registration as
        | { full_name?: string; phone?: string; preferred_language?: string }
        | undefined;
      if (!farmerAccount && pendingRegistration?.full_name) {
        const created = await supabase.rpc("register_farmer_account", {
          p_full_name: pendingRegistration.full_name,
          p_phone: pendingRegistration.phone || null,
          p_preferred_language: pendingRegistration.preferred_language === "sw" ? "sw" : "en",
        });
        if (!created.error) {
          const refreshed = await supabase.from("farmer_accounts").select("id, full_name, phone, preferred_language").maybeSingle();
          farmerAccount = refreshed.data;
          await supabase.auth.updateUser({ data: { agricredit_farmer_registration: null } });
        }
      }
      const membership = membershipResult.data?.[0] ?? null;
      const destination = resolveMobileAccountDestination({
        isAuthenticated: true,
        isPlatformAdmin: Boolean(isPlatformAdmin),
        hasActiveOrganisationMembership: Boolean(membership),
        hasFarmerAccount: Boolean(farmerAccount),
      });
      setRole(membership?.role ?? null);
      setOrganisationId(membership?.organisation_id ?? null);
      setWorkspace(destination === "application" ? "onboarding" : destination);
      if (destination === "onboarding" || destination === "application") {
        const invitationRows = await supabase.rpc("list_my_staff_invitations");
        setStaffInvitations(Array.isArray(invitationRows.data) ? invitationRows.data : []);
      }
      if (farmerAccount?.preferred_language === "sw" || farmerAccount?.preferred_language === "en") {
        setLocale(farmerAccount.preferred_language);
      }
      if (farmerAccount?.full_name) setFullName(farmerAccount.full_name);
      if (farmerAccount?.phone) setPhone(farmerAccount.phone);

      if (destination === "farmer") {
        const [farmRows, cropRows, applicationRows, loanRows, repaymentRows, invitationRows, linkRows, noteRows, farmerLinkRows, preferenceRows] = await Promise.all([
          supabase.from("farmer_farms").select("id, name, region, district, ward, village, size_hectares, latitude, longitude, updated_at").order("created_at", { ascending: false }),
          supabase.from("farmer_farm_crops").select("id, farm_id, crop, season, planted_on, harvested_on, yield_kg, gross_revenue, production_expenses, planting_month, expected_harvest_date, expected_sale_date, date_basis, updated_at").order("created_at", { ascending: false }),
          supabase.rpc("get_farmer_portal_applications"),
          supabase.rpc("get_farmer_portal_loans"),
          supabase.rpc("get_farmer_portal_repayments"),
          supabase.rpc("list_my_farmer_invitations"),
          supabase.rpc("list_my_linked_farmer_records"),
          supabase.from("farmer_notifications").select("id, title, body, read_at").order("created_at", { ascending: false }),
          supabase.rpc("list_my_farmer_links"),
          supabase.rpc("get_own_farmer_notification_preferences"),
        ]);
        setFarms((farmRows.data ?? []) as Array<Record<string, string | number | null>>);
        setCrops((cropRows.data ?? []) as Array<Record<string, string | number | null>>);
        setApplications(Array.isArray(applicationRows.data) ? applicationRows.data : []);
        setLoans(Array.isArray(loanRows.data) ? loanRows.data : []);
        setRepayments(Array.isArray(repaymentRows.data) ? repaymentRows.data : []);
        setInvitations(Array.isArray(invitationRows.data) ? invitationRows.data : []);
        const links = Array.isArray(linkRows.data) ? linkRows.data : [];
        setLinkedLenders(links);
        setFarmerLinks(Array.isArray(farmerLinkRows.data) ? farmerLinkRows.data : []);
        setSelectedLender((current) => current || links[0]?.organisation_id || "");
        setNotifications((noteRows.data ?? []) as Array<{ id: string; title: string; body: string; read_at: string | null }>);
        const preferenceRow = Array.isArray(preferenceRows.data) ? preferenceRows.data[0] : null;
        if (preferenceRow) {
          setFarmerPreferences({
            application_updates: preferenceRow.application_updates !== false,
            repayment_reminders: preferenceRow.repayment_reminders !== false,
            invitation_updates: preferenceRow.invitation_updates !== false,
          });
        }
        setSelectedFarmId((current) => current || String(farmRows.data?.[0]?.id ?? ""));
      }

      if (destination === "lender" && membership?.organisation_id) {
        const orgId = membership.organisation_id;
        const [farmerRows, applicationRows, loanRows, scheduleRows, memberRows, entitlementRows, visitRows, organisationRow, organisationNoteRows, organisationPreferenceRows] = await Promise.all([
          supabase.from("farmers").select("id, farmer_code, full_name, phone, region, primary_crop, status").eq("organisation_id", orgId).limit(50),
          supabase.from("loan_applications").select("id, loan_amount, workflow_status, farmer_id, repayment_coverage, season").eq("organisation_id", orgId).limit(50),
          supabase.from("loans").select("id, principal, status, farmer_id, total_repayment").eq("organisation_id", orgId).limit(50),
          supabase.from("repayment_schedule").select("id, loan_id, due_date, amount_due, amount_paid, status").eq("organisation_id", orgId).limit(100),
          supabase.from("organisation_members").select("user_id, role, status").eq("organisation_id", orgId),
          supabase.rpc("get_my_organisation_entitlements", { p_organisation_id: orgId }),
          supabase.from("field_captures").select("id, kind, captured_at, payload").eq("organisation_id", orgId).order("captured_at", { ascending: false }).limit(20),
          supabase.from("organisations").select("name, country").eq("id", orgId).maybeSingle(),
          supabase.from("organisation_notifications").select("id, title, body, read_at").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(20),
          supabase.rpc("get_own_organisation_notification_preferences"),
        ]);
        setFieldVisits((visitRows.data ?? []).map((row) => ({
          id: String(row.id),
          kind: String(row.kind),
          captured_at: String(row.captured_at),
          note: row.payload && typeof row.payload === "object" && "note" in row.payload ? String(row.payload.note) : "",
        })));
        setLenderFarmers((farmerRows.data ?? []) as Array<Record<string, string | number | null>>);
        setLenderApplications((applicationRows.data ?? []) as Array<Record<string, string | number | null>>);
        setLenderLoans((loanRows.data ?? []) as Array<Record<string, string | number | null>>);
        setSchedule((scheduleRows.data ?? []) as Array<Record<string, string | number | null>>);
        setMembers((memberRows.data ?? []) as Array<Record<string, string | null>>);
        setEntitlements(Array.isArray(entitlementRows.data) ? entitlementRows.data : []);
        setOrgProfileName(organisationRow.data?.name ?? "");
        setOrgProfileCountry(organisationRow.data?.country ?? "");
        setOrganisationNotifications((organisationNoteRows.data ?? []) as Array<{ id: string; title: string; body: string; read_at: string | null }>);
        const organisationPreferenceRow = Array.isArray(organisationPreferenceRows.data) ? organisationPreferenceRows.data[0] : null;
        if (organisationPreferenceRow) {
          setOrganisationPreferences({
            application_updates: organisationPreferenceRow.application_updates !== false,
            repayment_reminders: organisationPreferenceRow.repayment_reminders !== false,
            subscription_notices: organisationPreferenceRow.subscription_notices !== false,
          });
        }
        if (membership.role === "ORG_ADMIN") {
          const [invoiceRows, planRows] = await Promise.all([
            supabase.from("billing_invoices").select("id, amount_tzs, status, due_date").eq("organisation_id", orgId),
            supabase.rpc("list_public_plan_catalogue"),
          ]);
          setInvoices((invoiceRows.data ?? []) as Array<Record<string, string | number | null>>);
          setPlans(Array.isArray(planRows.data) ? planRows.data : []);
        } else {
          setInvoices([]);
          setPlans([]);
        }
        const upcoming = (scheduleRows.data ?? []).filter((row) => Number(row.amount_paid) < Number(row.amount_due));
        if (upcoming.length > 0) {
          const permission = await Notifications.requestPermissionsAsync();
          if (permission.granted) {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: "AgriCredit Pro",
                body: `${upcoming.length} repayment instalment(s) still have an unpaid balance.`,
              },
              trigger: null,
            });
          }
        }
      }
    } catch {
      setError("Unable to load this workspace. Check your connection and try again.");
    } finally {
      setLoading(false);
      setQueueItems(listOfflineCaptures());
      setQueueCount(listOfflineCaptures().length);
    }
  }

  function refreshQueue() {
    const items = listOfflineCaptures();
    setQueueItems(items);
    setQueueCount(items.length);
  }

  async function handleSignIn() {
    if (!supabaseConfigured) {
      setError(copy.missingConfig);
      return;
    }
    setLoading(true);
    setError("");
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setLoading(false);
    if (signInError) setError("Sign-in failed. Check your credentials and try again.");
  }

  async function handleRegister() {
    if (!supabaseConfigured) {
      setError(copy.missingConfig);
      return;
    }
    setLoading(true);
    setError("");
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          agricredit_farmer_registration: {
            full_name: fullName.trim(),
            phone: phone.trim(),
            preferred_language: locale,
          },
        },
        emailRedirectTo: "agricreditpro://",
      },
    });
    if (signUpError) {
      setLoading(false);
      setError("Unable to create the farmer login.");
      return;
    }
    if (!data.session) {
      setLoading(false);
      setNotice("Confirm your email, then sign in to finish the farmer account.");
      return;
    }
    const { error: registerError } = await supabase.rpc("register_farmer_account", {
      p_full_name: fullName.trim(),
      p_phone: phone.trim() || null,
      p_preferred_language: locale,
    });
    setLoading(false);
    if (registerError) setError("Unable to create the farmer account.");
  }

  async function handleReset() {
    if (!supabaseConfigured) {
      setError(copy.missingConfig);
      return;
    }
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: "agricreditpro://reset-password",
    });
    if (resetError) setError("Unable to send a password reset email.");
    else setNotice("If that account exists, a password reset email was sent.");
  }

  async function handleSignOut() {
    await bindOfflineQueueOwner(null);
    setQueueItems([]);
    setQueueCount(0);
    await supabase.auth.signOut();
  }

  async function captureGps() {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") {
      setError("Location permission is required to capture farm GPS coordinates.");
      return;
    }
    const position = await Location.getCurrentPositionAsync({});
    setGps(`${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`);
  }

  async function saveFarm() {
    const [latitude, longitude] = gps.split(",").map((part) => part.trim());
    const payload = {
      name: farmName.trim(),
      region: region.trim(),
      district: district.trim(),
      ward: ward.trim(),
      village: village.trim(),
      size: sizeHa.trim(),
      latitude: latitude ?? "",
      longitude: longitude ?? "",
    };
    if (!supabaseConfigured || !session) {
      await enqueueOfflineCapture({
        id: `farm-${Date.now()}`,
        kind: "farm",
        payload,
        createdAt: new Date().toISOString(),
      });
      setQueueCount(listOfflineCaptures().length);
      setNotice(copy.queued);
      return;
    }
    const { error: farmError } = await supabase.rpc("register_own_farm_capture", {
      p_client_id: `farm-${Date.now()}`,
      p_name: payload.name,
      p_region: payload.region || null,
      p_district: payload.district || null,
      p_village: payload.village || null,
      p_size_hectares: payload.size ? Number(payload.size) : null,
      p_latitude: payload.latitude ? Number(payload.latitude) : null,
      p_longitude: payload.longitude ? Number(payload.longitude) : null,
      p_ward: payload.ward || null,
    });
    if (farmError) {
      await enqueueOfflineCapture({
        id: `farm-${Date.now()}`,
        kind: "farm",
        payload,
        createdAt: new Date().toISOString(),
      });
      setQueueCount(listOfflineCaptures().length);
      setNotice(copy.queued);
      return;
    }
    setFarmName("");
    await loadWorkspace();
  }

  async function updateSelectedFarm() {
    if (!selectedFarmId) {
      setError("Select a farm before updating it.");
      return;
    }
    const [latitude, longitude] = gps.split(",").map((part) => part.trim());
    const { error: updateError } = await supabase.rpc("update_own_farm", {
      p_farm_id: selectedFarmId,
      p_name: farmName.trim(),
      p_region: region.trim() || null,
      p_district: district.trim() || null,
      p_village: village.trim() || null,
      p_size_hectares: sizeHa.trim() ? Number(sizeHa) : null,
      p_latitude: latitude ? Number(latitude) : null,
      p_longitude: longitude ? Number(longitude) : null,
      p_ward: ward.trim() || null,
    });
    if (updateError) setError("Unable to update this farm. The previous record was kept.");
    else {
      setNotice("Farm updated.");
      await loadWorkspace();
    }
  }

  async function saveCropCycle() {
    if (!selectedFarmId) {
      setError("Register a farm before recording a crop.");
      return;
    }
    const clientId = `crop-${Date.now()}`;
    const payload = {
      farmId: selectedFarmId,
      cropId: "",
      crop: cropName,
      season,
      plantingMonth,
      harvestDate,
      saleDate,
      seenUpdatedAt: "",
      gps,
    };
    if (!session) {
      await enqueueOfflineCapture({
        id: clientId,
        kind: "crop_cycle",
        payload,
        createdAt: new Date().toISOString(),
      });
      setNotice(copy.queued);
      refreshQueue();
      return;
    }
    const { data: cropId, error: cropError } = await supabase.rpc("add_own_farm_crop_capture", {
      p_client_id: clientId,
      p_farm_id: selectedFarmId,
      p_crop: cropName,
      p_season: season,
      p_planted_on: null,
      p_harvested_on: harvestDate || null,
      p_yield_kg: null,
      p_gross_revenue: null,
      p_production_expenses: null,
    });
    if (cropError || !cropId) {
      await enqueueOfflineCapture({
        id: clientId,
        kind: "crop_cycle",
        payload,
        createdAt: new Date().toISOString(),
      });
      setNotice(copy.queued);
      refreshQueue();
      return;
    }
    await supabase.rpc("save_own_crop_cycle_checked", {
      p_crop_id: cropId,
      p_planting_month: plantingMonth ? Number(plantingMonth) : null,
      p_expected_harvest_month: harvestDate ? Number(harvestDate.slice(5, 7)) : null,
      p_expected_harvest_date: harvestDate || null,
      p_expected_sale_date: saleDate || null,
      p_other_income: null,
      p_existing_obligations: null,
      p_date_basis: "ESTIMATED",
      p_seen_updated_at: null,
    });
    await loadWorkspace();
  }

  async function updateSelectedCropCycle() {
    const selectedCrop = crops.find((item) => String(item.id) === selectedCropId);
    if (!selectedCrop) {
      setError("Select a crop before updating its cycle.");
      return;
    }
    const seenUpdatedAt = selectedCrop.updated_at ? String(selectedCrop.updated_at) : "";
    const clientId = `crop-update-${selectedCropId}`;
    const payload = {
      farmId: String(selectedCrop.farm_id ?? selectedFarmId),
      cropId: selectedCropId,
      crop: cropName,
      season,
      plantingMonth,
      harvestDate,
      saleDate,
      seenUpdatedAt,
    };
    if (!session) {
      await enqueueOfflineCapture({ id: clientId, kind: "crop_cycle", payload, createdAt: new Date().toISOString() });
      setNotice(copy.queued);
      refreshQueue();
      return;
    }
    const { data: saved, error: saveError } = await supabase.rpc("save_own_crop_cycle_checked", {
      p_crop_id: selectedCropId,
      p_planting_month: plantingMonth ? Number(plantingMonth) : null,
      p_expected_harvest_month: harvestDate ? Number(harvestDate.slice(5, 7)) : null,
      p_expected_harvest_date: harvestDate || null,
      p_expected_sale_date: saleDate || null,
      p_other_income: null,
      p_existing_obligations: null,
      p_date_basis: "ESTIMATED",
      p_seen_updated_at: seenUpdatedAt || null,
    });
    if (saveError) {
      await enqueueOfflineCapture({ id: clientId, kind: "crop_cycle", payload, createdAt: new Date().toISOString() });
      setNotice(copy.queued);
      refreshQueue();
      return;
    }
    if (saved === "CONFLICT") {
      await enqueueOfflineCapture({ id: clientId, kind: "crop_cycle", payload, createdAt: new Date().toISOString() });
      await markOfflineCaptureConflict(clientId, copy.conflict);
      setError(copy.conflict);
      refreshQueue();
      return;
    }
    setNotice("Crop cycle updated.");
    await loadWorkspace();
  }

  async function syncQueue() {
    if (!session) {
      setError("Sign in before synchronising.");
      return;
    }
    const result = await syncOfflineCaptures(async (item) => {
      if (item.kind === "farm") {
        const { error: farmError } = await supabase.rpc("register_own_farm_capture", {
          p_client_id: item.id,
          p_name: item.payload.name,
          p_region: item.payload.region || null,
          p_district: item.payload.district || null,
          p_village: item.payload.village || null,
          p_size_hectares: item.payload.size ? Number(item.payload.size) : null,
          p_latitude: item.payload.latitude ? Number(item.payload.latitude) : null,
          p_longitude: item.payload.longitude ? Number(item.payload.longitude) : null,
          p_ward: item.payload.ward || null,
        });
        if (farmError) throw new Error(farmError.message);
        return "accepted";
      }
      if (item.kind === "loan_application") {
        const { error: applicationError } = await supabase.rpc("submit_own_loan_application_once", {
          p_client_id: item.id,
          p_organisation_id: item.payload.organisationId,
          p_loan_amount: Number(item.payload.amount),
          p_term_months: Number(item.payload.term),
          p_interest_rate: Number(item.payload.rate),
          p_expected_revenue: Number(item.payload.revenue),
          p_total_expenses: Number(item.payload.expenses),
          p_loan_purpose: item.payload.purpose,
          p_season: item.payload.season,
          p_notes: item.payload.notes,
          p_farm_id: item.payload.farmId || null,
          p_crop_id: item.payload.cropId || null,
          p_seeds_cost: item.payload.seeds ? Number(item.payload.seeds) : null,
          p_fertilizer_cost: item.payload.fertilizer ? Number(item.payload.fertilizer) : null,
          p_pesticide_cost: item.payload.pesticide ? Number(item.payload.pesticide) : null,
          p_labour_cost: item.payload.labour ? Number(item.payload.labour) : null,
          p_machinery_cost: item.payload.machinery ? Number(item.payload.machinery) : null,
          p_irrigation_cost: item.payload.irrigation ? Number(item.payload.irrigation) : null,
          p_transport_cost: item.payload.transport ? Number(item.payload.transport) : null,
          p_other_cost: item.payload.other ? Number(item.payload.other) : null,
        });
        if (applicationError) throw new Error(applicationError.message);
        return "accepted";
      }
      if (item.kind === "farmer_registration") {
        if (!organisationId) throw new Error("An organisation membership is required to register a farmer.");
        const { error: registerError } = await supabase.rpc("register_organisation_farmer_capture", {
          p_organisation_id: organisationId,
          p_client_id: item.id,
          p_full_name: item.payload.fullName,
          p_phone: item.payload.phone || null,
          p_email: null,
          p_region: item.payload.region,
          p_district: item.payload.district || null,
          p_village: item.payload.village || null,
          p_farm_size_ha: Number(item.payload.farmSize),
          p_primary_crop: item.payload.crop,
        });
        if (registerError) throw new Error(registerError.message);
        return "accepted";
      }
      if (item.kind === "crop_cycle") {
        let cropId = item.payload.cropId || "";
        if (!cropId) {
          const created = await supabase.rpc("add_own_farm_crop_capture", {
            p_client_id: item.id,
            p_farm_id: item.payload.farmId,
            p_crop: item.payload.crop,
            p_season: item.payload.season || "2027",
            p_planted_on: null,
            p_harvested_on: item.payload.harvestDate || null,
            p_yield_kg: null,
            p_gross_revenue: null,
            p_production_expenses: null,
          });
          cropId = created.data ?? "";
          if (created.error || !cropId) throw new Error(created.error?.message ?? "Crop sync failed");
        }
        const { data: saved } = await supabase.rpc("save_own_crop_cycle_checked", {
          p_crop_id: cropId,
          p_planting_month: item.payload.plantingMonth ? Number(item.payload.plantingMonth) : null,
          p_expected_harvest_month: item.payload.harvestDate ? Number(item.payload.harvestDate.slice(5, 7)) : null,
          p_expected_harvest_date: item.payload.harvestDate || null,
          p_expected_sale_date: item.payload.saleDate || null,
          p_other_income: null,
          p_existing_obligations: null,
          p_date_basis: "ESTIMATED",
          p_seen_updated_at: seenUpdatedAtForSync(item.payload),
        });
        return saved === "CONFLICT" ? "conflict" : "accepted";
      }
      if (!organisationId) throw new Error("An organisation membership is required for field visits.");
      const { error: uploadError } = await supabase.rpc("record_field_capture", {
        p_organisation_id: organisationId,
        p_client_id: item.id,
        p_kind: item.kind === "observation" ? "farmer_note" : item.kind,
        p_payload: item.payload,
        p_captured_at: item.createdAt,
      });
      if (uploadError) throw new Error(uploadError.message);
      return "accepted";
    });
    refreshQueue();
    setNotice(
      `${result.accepted} accepted. ${result.conflicts} conflict(s). ${result.failed} failed. ${copy.restartSafe}`,
    );
    if (result.failed > 0) setError(copy.failedSync);
    await loadWorkspace();
  }

  async function respond(invitationId: string, decision: "APPROVED" | "REJECTED") {
    if (decision === "APPROVED" && selectedScopes.length === 0) {
      setError("Select at least one permission before approving.");
      return;
    }
    const { error: invitationError } = await supabase.rpc("respond_to_bound_farmer_invitation", {
      p_invitation_id: invitationId,
      p_decision: decision,
      p_scopes: selectedScopes,
    });
    if (invitationError) setError("Unable to respond to this invitation.");
    else await loadWorkspace();
  }

  async function saveHarvest() {
    const crop = crops.find((item) => String(item.id) === selectedCropId);
    if (!crop) {
      setError("Select a crop before recording a harvest.");
      return;
    }
    const { error: harvestError } = await supabase.rpc("update_own_farm_crop", {
      p_crop_id: selectedCropId,
      p_crop: String(crop.crop ?? cropName),
      p_season: String(crop.season ?? season),
      p_planted_on: crop.planted_on ? String(crop.planted_on) : null,
      p_harvested_on: actualHarvestDate || null,
      p_yield_kg: actualYield ? Number(actualYield) : null,
      p_gross_revenue: actualRevenue ? Number(actualRevenue) : null,
      p_production_expenses: actualExpenses ? Number(actualExpenses) : null,
    });
    if (harvestError) {
      setError("Unable to save this harvest. The previous crop record was kept.");
      return;
    }
    const costs = [costSeeds, costFertilizer, costPesticide, costLabour, costMachinery, costIrrigation, costTransport, costOther];
    if (costs.some((value) => value.trim())) {
      const { error: costError } = await supabase.rpc("save_own_crop_cost_breakdown", {
        p_crop_id: selectedCropId,
        p_seeds_cost: costSeeds ? Number(costSeeds) : null,
        p_fertilizer_cost: costFertilizer ? Number(costFertilizer) : null,
        p_pesticide_cost: costPesticide ? Number(costPesticide) : null,
        p_labour_cost: costLabour ? Number(costLabour) : null,
        p_machinery_cost: costMachinery ? Number(costMachinery) : null,
        p_irrigation_cost: costIrrigation ? Number(costIrrigation) : null,
        p_transport_cost: costTransport ? Number(costTransport) : null,
        p_other_cost: costOther ? Number(costOther) : null,
      });
      if (costError) {
        setError("The harvest was saved, but the production-cost breakdown could not be stored.");
        return;
      }
    }
    setNotice("Harvest saved.");
    await loadWorkspace();
  }

  async function registerFieldFarmer() {
    if (!organisationId || !canRegisterFarmers(role)) {
      setError("Your role cannot register farmers.");
      return;
    }
    const clientId = `farmer-${Date.now()}`;
    const payload = {
      fullName: newFarmerName.trim(),
      phone: newFarmerPhone.trim(),
      region: newFarmerRegion.trim(),
      district: newFarmerDistrict.trim(),
      village: newFarmerVillage.trim(),
      farmSize: newFarmerSize.trim(),
      crop: newFarmerCrop.trim(),
    };
    if (!session) {
      await enqueueOfflineCapture({
        id: clientId,
        kind: "farmer_registration",
        payload,
        createdAt: new Date().toISOString(),
      });
      setQueueCount(listOfflineCaptures().length);
      setNotice(copy.queued);
      return;
    }
    const { error: registerError } = await supabase.rpc("register_organisation_farmer_capture", {
      p_organisation_id: organisationId,
      p_client_id: clientId,
      p_full_name: payload.fullName,
      p_phone: payload.phone || null,
      p_email: null,
      p_region: payload.region,
      p_district: payload.district || null,
      p_village: payload.village || null,
      p_farm_size_ha: Number(payload.farmSize),
      p_primary_crop: payload.crop,
    });
    if (registerError) {
      await enqueueOfflineCapture({
        id: clientId,
        kind: "farmer_registration",
        payload,
        createdAt: new Date().toISOString(),
      });
      setQueueCount(listOfflineCaptures().length);
      setNotice(copy.queued);
      return;
    }
    setNewFarmerName("");
    setNotice("Farmer registered. The farmer account is not linked until they approve an invitation.");
    await loadWorkspace();
  }

  async function inviteFarmer(farmerId: number, phone: string) {
    const { error: invitationError } = await supabase.rpc("create_farmer_link_invitation", {
      p_organisation_farmer_id: farmerId,
      p_invited_phone: phone || null,
      p_expires_in_hours: 72,
    });
    if (invitationError) setError("Unable to create a farmer invitation.");
    else setNotice("Invitation created. The farmer must sign in and approve it before any link exists.");
  }

  function applicationDraftPayload() {
    return {
      organisationId: selectedLender,
      amount: applicationAmount,
      term: applicationTerm,
      rate: applicationRate,
      purpose: applicationPurpose.trim(),
      revenue: applicationRevenue,
      expenses: applicationExpenses,
      season,
      notes: "Submitted from the mobile farmer portal",
      farmId: selectedFarmId,
      cropId: selectedCropId,
      seeds: costSeeds,
      fertilizer: costFertilizer,
      pesticide: costPesticide,
      labour: costLabour,
      machinery: costMachinery,
      irrigation: costIrrigation,
      transport: costTransport,
      other: costOther,
    };
  }

  async function saveApplicationDraft() {
    if (!selectedLender) {
      setError("Approve a lender invitation before saving an application draft.");
      return;
    }
    const clientId = `loan-${Date.now()}`;
    await enqueueOfflineCapture({
      id: clientId,
      kind: "loan_application",
      payload: applicationDraftPayload(),
      createdAt: new Date().toISOString(),
    });
    refreshQueue();
    setNotice("Application draft saved on this device. It is not submitted until synchronisation succeeds.");
  }

  async function submitApplication() {
    if (!selectedLender) {
      setError("Approve a lender invitation before submitting an application.");
      return;
    }
    const clientId = `loan-${Date.now()}`;
    const payload = applicationDraftPayload();
    if (!session) {
      await enqueueOfflineCapture({ id: clientId, kind: "loan_application", payload, createdAt: new Date().toISOString() });
      refreshQueue();
      setNotice("Application draft saved on this device. It is not submitted until synchronisation succeeds.");
      return;
    }
    const { error: applicationError } = await supabase.rpc("submit_own_loan_application_once", {
      p_client_id: clientId,
      p_organisation_id: selectedLender,
      p_loan_amount: Number(applicationAmount),
      p_term_months: Number(applicationTerm),
      p_interest_rate: Number(applicationRate),
      p_expected_revenue: Number(applicationRevenue),
      p_total_expenses: Number(applicationExpenses),
      p_loan_purpose: applicationPurpose.trim(),
      p_season: season,
      p_notes: "Submitted from the mobile farmer portal",
      p_farm_id: selectedFarmId || null,
      p_crop_id: selectedCropId || null,
      p_seeds_cost: costSeeds ? Number(costSeeds) : null,
      p_fertilizer_cost: costFertilizer ? Number(costFertilizer) : null,
      p_pesticide_cost: costPesticide ? Number(costPesticide) : null,
      p_labour_cost: costLabour ? Number(costLabour) : null,
      p_machinery_cost: costMachinery ? Number(costMachinery) : null,
      p_irrigation_cost: costIrrigation ? Number(costIrrigation) : null,
      p_transport_cost: costTransport ? Number(costTransport) : null,
      p_other_cost: costOther ? Number(costOther) : null,
    });
    if (applicationError) {
      const message = applicationError.message || "";
      if (/network|fetch|offline|timeout/i.test(message)) {
        await enqueueOfflineCapture({ id: clientId, kind: "loan_application", payload, createdAt: new Date().toISOString() });
        refreshQueue();
        setNotice("The connection failed. The draft is saved on this device and is not submitted yet.");
        return;
      }
      setError(message || "Unable to submit this application.");
      return;
    }
    setNotice("Application submitted. The server recalculates repayment coverage.");
    await loadWorkspace();
  }

  async function uploadDocument(fromCamera: boolean) {
    const uploadable = await supabase.rpc("list_my_uploadable_applications");
    const application = Array.isArray(uploadable.data) ? uploadable.data[0] : null;
    if (!application) {
      setError("Submit an application before uploading a document.");
      return;
    }
    let uri = "";
    let name = "document.jpg";
    let mime = "image/jpeg";
    let size = 0;
    if (fromCamera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError("Camera permission is required to photograph a document.");
        return;
      }
      const photo = await ImagePicker.launchCameraAsync({ quality: 0.7 });
      if (photo.canceled || !photo.assets[0]) return;
      uri = photo.assets[0].uri;
      size = photo.assets[0].fileSize ?? 0;
    } else {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets[0]) return;
      uri = picked.assets[0].uri;
      name = picked.assets[0].name;
      mime = picked.assets[0].mimeType ?? "application/pdf";
      size = picked.assets[0].size ?? 0;
    }
    if (size > 5 * 1024 * 1024) {
      setError("Upload a file smaller than 5 MB.");
      return;
    }
    const path = `${application.organisation_id}/${application.application_id}/${Date.now()}-${name.replace(/[^A-Za-z0-9._-]+/g, "-")}`;
    const fileResponse = await fetch(uri);
    const blob = await fileResponse.blob();
    const uploaded = await supabase.storage.from("application-documents").upload(path, blob, { contentType: mime });
    if (uploaded.error) {
      setError("The document could not be stored. Existing records were not changed.");
      return;
    }
    const registered = await supabase.rpc("register_application_document", {
      p_application_id: application.application_id,
      p_document_type: fromCamera ? "FARM_RECORD" : "OTHER",
      p_file_name: name,
      p_mime_type: mime,
      p_byte_size: size || blob.size,
      p_storage_path: path,
    });
    if (registered.error) setError("The document was stored but could not be registered.");
    else setNotice("Document uploaded to the private application folder.");
  }

  async function reviewApplication(applicationId: number, decision: "APPROVED" | "REJECTED" | "NEEDS_INFORMATION") {
    const { error: reviewError } = await supabase.rpc("review_loan_application", {
      p_application_id: applicationId,
      p_decision: decision,
      p_comment: reviewComment.trim() || (decision === "APPROVED" ? "Reviewed on mobile" : null),
      p_override_justification: null,
    });
    if (reviewError) setError(reviewError.message);
    else await loadWorkspace();
  }

  async function saveFieldVisit() {
    if (!organisationId || !canRecordFieldVisits(role)) {
      setError("Your role cannot record field visits.");
      return;
    }
    const clientId = `visit-${Date.now()}`;
    const payload = { note: visitNote, gps };
    if (!session) {
      await enqueueOfflineCapture({ id: clientId, kind: "field_visit", payload, createdAt: new Date().toISOString() });
      setVisitNote("");
      refreshQueue();
      setNotice(copy.queued);
      return;
    }
    const { error: visitError } = await supabase.rpc("record_field_capture", {
      p_organisation_id: organisationId,
      p_client_id: clientId,
      p_kind: "field_visit",
      p_payload: payload,
      p_captured_at: new Date().toISOString(),
    });
    if (visitError) {
      await enqueueOfflineCapture({ id: clientId, kind: "field_visit", payload, createdAt: new Date().toISOString() });
      setVisitNote("");
      refreshQueue();
      setNotice(copy.queued);
      return;
    }
    setVisitNote("");
    setNotice("Field visit saved.");
    await loadWorkspace();
  }

  async function disburseApplication(applicationId: number) {
    if (!canDisburseLoans(role)) {
      setError("Your role cannot authorise a loan.");
      return;
    }
    if (!loanStartDate) {
      setError("Enter the loan start date before authorising.");
      return;
    }
    const { data, error: disburseError } = await supabase.rpc("disburse_approved_application", {
      p_application_id: applicationId,
      p_start_date: loanStartDate,
    });
    if (disburseError) setError(disburseError.message);
    else {
      setNotice(`Loan authorised. New loan ID: ${String(data)}`);
      await loadWorkspace();
    }
  }

  async function recordPayment() {
    const { error: paymentError } = await supabase.rpc("record_loan_payment", {
      p_schedule_id: Number(selectedScheduleId),
      p_amount: Number(paymentAmount),
      p_payment_date: new Date().toISOString().slice(0, 10),
      p_payment_method: "Mobile money",
      p_reference: null,
      p_notes: "Recorded from the mobile lender workspace",
    });
    if (paymentError) setError(paymentError.message);
    else await loadWorkspace();
  }

  const portfolio = useMemo(() => {
    const outstanding = schedule.reduce((sum, row) => sum + Math.max(Number(row.amount_due) - Number(row.amount_paid), 0), 0);
    const overdue = schedule.filter((row) => String(row.due_date) < new Date().toISOString().slice(0, 10) && Number(row.amount_paid) < Number(row.amount_due));
    return { outstanding, overdue: overdue.length, active: lenderLoans.filter((loan) => loan.status === "ACTIVE").length };
  }, [schedule, lenderLoans]);

  if (checkingSession) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#16794B" />
        <Text style={styles.muted}>Restoring your secure session...</Text>
        <StatusBar style="dark" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={[styles.content, tablet && styles.tablet]}>
          <Text style={styles.brand}>{copy.brand}</Text>
          <Text style={styles.tagline}>{copy.tagline}</Text>
          <View style={styles.row}>
            <Pressable style={styles.chip} onPress={() => void changeLocale("en")}><Text>{copy.english}</Text></Pressable>
            <Pressable style={styles.chip} onPress={() => void changeLocale("sw")}><Text>{copy.swahili}</Text></Pressable>
          </View>

          {!session ? (
            <View style={styles.card}>
              <Text style={styles.heading}>{authMode === "register" ? copy.register : authMode === "reset" ? copy.resetPassword : copy.signIn}</Text>
              {authMode === "register" ? (
                <>
                  <Field label={copy.fullName} value={fullName} onChange={setFullName} />
                  <Field label={copy.phone} value={phone} onChange={setPhone} />
                </>
              ) : null}
              <Field label={copy.email} value={email} onChange={setEmail} />
              {authMode !== "reset" ? <Field label={copy.password} value={password} onChange={setPassword} secret /> : null}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              {notice ? <Text style={styles.notice}>{notice}</Text> : null}
              <Pressable style={styles.button} onPress={() => void (authMode === "register" ? handleRegister() : authMode === "reset" ? handleReset() : handleSignIn())}>
                <Text style={styles.buttonText}>{authMode === "register" ? copy.register : authMode === "reset" ? copy.resetPassword : copy.signIn}</Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={() => setAuthMode(authMode === "signin" ? "register" : "signin")}>
                <Text style={styles.secondaryButtonText}>{authMode === "signin" ? copy.register : copy.signIn}</Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={() => setAuthMode("reset")}>
                <Text style={styles.secondaryButtonText}>{copy.resetPassword}</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.heading}>
                {workspace === "farmer" ? copy.farmerHome : workspace === "lender" ? copy.lenderHome : workspace === "platform" ? "Platform administration" : "Account setup"}
              </Text>
              <Text style={styles.account}>{session.user.email}</Text>
              {loading ? <ActivityIndicator color="#16794B" /> : null}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              {notice ? <Text style={styles.notice}>{notice}</Text> : null}

              {workspace === "onboarding" ? (
                <>
                  <Field label={copy.fullName} value={fullName} onChange={setFullName} />
                  <Pressable style={styles.button} onPress={() => void handleRegister()}><Text style={styles.buttonText}>{copy.register}</Text></Pressable>
                  {staffInvitations.map((invitation) => (
                    <View key={invitation.invitation_id}>
                      <Text style={styles.notice}>{copy.staffInvitation}: {invitation.organisation_name} · {invitation.role}</Text>
                      <Pressable
                        style={styles.button}
                        onPress={() => void supabase.rpc("respond_to_staff_invitation", {
                          p_invitation_id: invitation.invitation_id,
                          p_decision: "ACCEPTED",
                          p_invitation_token: null,
                        }).then(({ error: invitationError }) => {
                          if (invitationError) setError("Unable to accept this staff invitation.");
                          else {
                            setNotice("Staff invitation accepted. Reload to open the lender workspace.");
                            void loadWorkspace();
                          }
                        })}
                      >
                        <Text style={styles.buttonText}>{copy.acceptInvitation}</Text>
                      </Pressable>
                      <Pressable
                        style={styles.secondaryButton}
                        onPress={() => void supabase.rpc("respond_to_staff_invitation", {
                          p_invitation_id: invitation.invitation_id,
                          p_decision: "REJECTED",
                          p_invitation_token: null,
                        }).then(({ error: invitationError }) => {
                          if (invitationError) setError("Unable to reject this staff invitation.");
                          else {
                            setNotice("Staff invitation rejected.");
                            void loadWorkspace();
                          }
                        })}
                      >
                        <Text style={styles.secondaryButtonText}>{copy.rejectInvitation}</Text>
                      </Pressable>
                    </View>
                  ))}
                </>
              ) : null}

              {workspace === "farmer" ? (
                <>
                  <Tabs
                    items={[
                      ["home", copy.farmerHome],
                      ["farms", copy.farms],
                      ["loans", copy.loans],
                      ["links", copy.links],
                      ["more", copy.more],
                    ]}
                    value={farmerTab}
                    onChange={(value) => setFarmerTab(value as FarmerTab)}
                  />
                  {farmerTab === "home" ? (
                    <>
                      <Text style={styles.notice}>{copy.consentNote}</Text>
                      <Text style={styles.notice}>{farms.length} farm(s) · {loans.length} loan(s) · {queueCount} queued</Text>
                      <Text style={styles.notice}>{copy.timingRisk} {copy.estimated}</Text>
                    </>
                  ) : null}
                  {farmerTab === "farms" ? (
                    <>
                      {farms.map((farm) => (
                        <Pressable
                          key={String(farm.id)}
                          style={styles.secondaryButton}
                          onPress={() => {
                            setSelectedFarmId(String(farm.id));
                            setFarmName(String(farm.name ?? ""));
                            setRegion(String(farm.region ?? ""));
                            setDistrict(String(farm.district ?? ""));
                            setWard(String(farm.ward ?? ""));
                            setVillage(String(farm.village ?? ""));
                            setSizeHa(farm.size_hectares == null ? "" : String(farm.size_hectares));
                            setGps(farm.latitude && farm.longitude ? `${farm.latitude}, ${farm.longitude}` : "");
                          }}
                        >
                          <Text style={styles.secondaryButtonText}>{selectedFarmId === String(farm.id) ? "Selected: " : ""}{String(farm.name)} · {String(farm.region ?? "")}</Text>
                        </Pressable>
                      ))}
                      {crops.map((crop) => (
                        <Pressable key={String(crop.id)} style={styles.secondaryButton} onPress={() => {
                          setSelectedCropId(String(crop.id));
                          setSelectedFarmId(String(crop.farm_id ?? selectedFarmId));
                          setCropName(String(crop.crop ?? "Maize"));
                          setSeason(String(crop.season ?? ""));
                          setActualHarvestDate(String(crop.harvested_on ?? ""));
                          setActualYield(crop.yield_kg == null ? "" : String(crop.yield_kg));
                          setActualRevenue(crop.gross_revenue == null ? "" : String(crop.gross_revenue));
                          setActualExpenses(crop.production_expenses == null ? "" : String(crop.production_expenses));
                        }}>
                          <Text style={styles.secondaryButtonText}>
                            {selectedCropId === String(crop.id) ? "Selected: " : ""}{String(crop.crop)} · {String(crop.season ?? "")} · harvest {String(crop.harvested_on ?? crop.expected_harvest_date ?? "not recorded")} · yield {String(crop.yield_kg ?? "not recorded")}
                          </Text>
                        </Pressable>
                      ))}
                      <Field label="Farm name" value={farmName} onChange={setFarmName} />
                      <Field label="Region" value={region} onChange={setRegion} />
                      <Field label="District" value={district} onChange={setDistrict} />
                      <Field label="Ward" value={ward} onChange={setWard} />
                      <Field label="Village" value={village} onChange={setVillage} />
                      <Field label="Size hectares" value={sizeHa} onChange={setSizeHa} />
                      <Field label="GPS" value={gps} onChange={setGps} />
                      <Pressable style={styles.secondaryButton} onPress={() => void captureGps()}><Text style={styles.secondaryButtonText}>{copy.captureGps}</Text></Pressable>
                      <Pressable style={styles.button} onPress={() => void saveFarm()}><Text style={styles.buttonText}>{copy.save}</Text></Pressable>
                      {selectedFarmId ? (
                        <Pressable style={styles.secondaryButton} onPress={() => void updateSelectedFarm()}><Text style={styles.secondaryButtonText}>{copy.updateFarm}</Text></Pressable>
                      ) : null}
                      <Field label="Crop" value={cropName} onChange={setCropName} />
                      <Field label="Season" value={season} onChange={setSeason} />
                      <Field label="Planting month" value={plantingMonth} onChange={setPlantingMonth} />
                      <Field label="Expected harvest YYYY-MM-DD" value={harvestDate} onChange={setHarvestDate} />
                      <Field label="Expected sale YYYY-MM-DD" value={saleDate} onChange={setSaleDate} />
                      <Pressable style={styles.button} onPress={() => void saveCropCycle()}><Text style={styles.buttonText}>{copy.saveCrop}</Text></Pressable>
                      {selectedCropId ? (
                        <Pressable style={styles.secondaryButton} onPress={() => void updateSelectedCropCycle()}><Text style={styles.secondaryButtonText}>{copy.updateCropCycle}</Text></Pressable>
                      ) : null}
                      {selectedCropId ? (
                        <>
                          <Field label={copy.yieldKg} value={actualYield} onChange={setActualYield} />
                          <Field label={copy.revenue} value={actualRevenue} onChange={setActualRevenue} />
                          <Field label={copy.expenses} value={actualExpenses} onChange={setActualExpenses} />
                          <Field label="Harvested YYYY-MM-DD" value={actualHarvestDate} onChange={setActualHarvestDate} />
                          <Field label={copy.seedsCost} value={costSeeds} onChange={setCostSeeds} />
                          <Field label={copy.fertilizerCost} value={costFertilizer} onChange={setCostFertilizer} />
                          <Field label={copy.pesticideCost} value={costPesticide} onChange={setCostPesticide} />
                          <Field label={copy.labourCost} value={costLabour} onChange={setCostLabour} />
                          <Field label={copy.machineryCost} value={costMachinery} onChange={setCostMachinery} />
                          <Field label={copy.irrigationCost} value={costIrrigation} onChange={setCostIrrigation} />
                          <Field label={copy.transportCost} value={costTransport} onChange={setCostTransport} />
                          <Field label={copy.otherCost} value={costOther} onChange={setCostOther} />
                          <Pressable style={styles.button} onPress={() => void saveHarvest()}><Text style={styles.buttonText}>{copy.saveHarvest}</Text></Pressable>
                        </>
                      ) : null}
                    </>
                  ) : null}
                  {farmerTab === "loans" ? (
                    <>
                      <Text style={styles.notice}>{copy.yieldNote}</Text>
                      {applications.map((item) => (
                        <Text key={String(item.application_id)} style={styles.notice}>
                          {String(item.organisation_name)} · {String(item.workflow_status)}
                          {item.loan_amount == null ? "" : ` · ${formatTzs(Number(item.loan_amount), locale)}`}
                          {item.term_months == null ? "" : ` · ${String(item.term_months)} months`}
                          {item.loan_purpose ? ` · ${String(item.loan_purpose)}` : ""}
                        </Text>
                      ))}
                      {queueItems.filter((item) => item.kind === "loan_application").map((item) => (
                        <Text key={item.id} style={styles.notice}>
                          Local draft · {item.payload.amount} · {item.status}. Not submitted until synchronisation succeeds.
                        </Text>
                      ))}
                      {loans.map((item) => <Text key={String(item.loan_id)} style={styles.notice}>{String(item.organisation_name)} · {formatTzs(Number(item.principal ?? 0), locale)} · {String(item.status)}</Text>)}
                      {repayments.map((item, index) => <Text key={`${item.loan_id}-${index}`} style={styles.notice}>Due {String(item.due_date)} · {formatTzs(Number(item.amount_due ?? 0), locale)}</Text>)}
                      {linkedLenders.map((lender) => (
                        <Pressable key={lender.organisation_id} style={styles.secondaryButton} onPress={() => setSelectedLender(lender.organisation_id)}>
                          <Text style={styles.secondaryButtonText}>{selectedLender === lender.organisation_id ? "Selected: " : ""}{lender.organisation_name}</Text>
                        </Pressable>
                      ))}
                      <Field label="Amount" value={applicationAmount} onChange={setApplicationAmount} />
                      <Field label="Term months" value={applicationTerm} onChange={setApplicationTerm} />
                      <Field label="Interest rate" value={applicationRate} onChange={setApplicationRate} />
                      <Field label="Purpose" value={applicationPurpose} onChange={setApplicationPurpose} />
                      <Field label="Expected revenue" value={applicationRevenue} onChange={setApplicationRevenue} />
                      <Field label="Expenses" value={applicationExpenses} onChange={setApplicationExpenses} />
                      <Field label={copy.seedsCost} value={costSeeds} onChange={setCostSeeds} />
                      <Field label={copy.fertilizerCost} value={costFertilizer} onChange={setCostFertilizer} />
                      <Field label={copy.pesticideCost} value={costPesticide} onChange={setCostPesticide} />
                      <Field label={copy.labourCost} value={costLabour} onChange={setCostLabour} />
                      <Field label={copy.machineryCost} value={costMachinery} onChange={setCostMachinery} />
                      <Field label={copy.irrigationCost} value={costIrrigation} onChange={setCostIrrigation} />
                      <Field label={copy.transportCost} value={costTransport} onChange={setCostTransport} />
                      <Field label={copy.otherCost} value={costOther} onChange={setCostOther} />
                      <Pressable style={styles.secondaryButton} onPress={() => void saveApplicationDraft()}><Text style={styles.secondaryButtonText}>Save draft on this device</Text></Pressable>
                      <Pressable style={styles.button} onPress={() => void submitApplication()}><Text style={styles.buttonText}>Submit application</Text></Pressable>
                    </>
                  ) : null}
                  {farmerTab === "links" ? (
                    <>
                      <Text style={styles.notice}>{copy.consentNote}</Text>
                      {SCOPES.map((scope) => (
                        <Pressable key={scope} style={styles.chip} onPress={() => setSelectedScopes((current) => current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope])}>
                          <Text>{selectedScopes.includes(scope) ? "Selected: " : ""}{scope}</Text>
                        </Pressable>
                      ))}
                      {invitations.map((invitation) => (
                        <View key={invitation.invitation_id}>
                          <Text style={styles.heading}>{invitation.organisation_name}</Text>
                          <Pressable style={styles.button} onPress={() => void respond(invitation.invitation_id, "APPROVED")}><Text style={styles.buttonText}>{copy.approve}</Text></Pressable>
                          <Pressable style={styles.secondaryButton} onPress={() => void respond(invitation.invitation_id, "REJECTED")}><Text style={styles.secondaryButtonText}>{copy.reject}</Text></Pressable>
                        </View>
                      ))}
                      {farmerLinks.map((link) => (
                        <View key={link.link_id}>
                          <Text style={styles.notice}>{link.organisation_name} · {link.status}</Text>
                          {link.status === "ACTIVE" ? (
                            <>
                              <Pressable
                                style={styles.secondaryButton}
                                onPress={() => void supabase.rpc("update_own_farmer_consent_scopes", { p_link_id: link.link_id, p_scopes: selectedScopes }).then(({ error: consentError }) => {
                                  if (consentError) setError("Unable to update shared information.");
                                  else void loadWorkspace();
                                })}
                              >
                                <Text style={styles.secondaryButtonText}>Update shared information</Text>
                              </Pressable>
                              <Pressable
                                style={styles.secondaryButton}
                                onPress={() => void supabase.rpc("revoke_farmer_organisation_link", { p_link_id: link.link_id }).then(({ error: revokeError }) => {
                                  if (revokeError) setError("Unable to revoke this lender link.");
                                  else void loadWorkspace();
                                })}
                              >
                                <Text style={styles.secondaryButtonText}>Revoke</Text>
                              </Pressable>
                            </>
                          ) : null}
                        </View>
                      ))}
                    </>
                  ) : null}
                  {farmerTab === "more" ? (
                    <>
                      <Field label={copy.fullName} value={fullName} onChange={setFullName} />
                      <Field label={copy.phone} value={phone} onChange={setPhone} />
                      <Pressable style={styles.button} onPress={() => void supabase.rpc("update_own_farmer_profile", { p_full_name: fullName, p_phone: phone, p_preferred_language: locale }).then(() => setNotice("Profile saved."))}><Text style={styles.buttonText}>{copy.profile}</Text></Pressable>
                      <Pressable style={styles.secondaryButton} onPress={() => void uploadDocument(false)}><Text style={styles.secondaryButtonText}>{copy.documents}</Text></Pressable>
                      <Pressable style={styles.secondaryButton} onPress={() => void uploadDocument(true)}><Text style={styles.secondaryButtonText}>Photograph document</Text></Pressable>
                      <Text style={styles.heading}>{copy.notificationPreferences}</Text>
                      <View style={styles.row}>
                        <Text style={styles.notice}>{copy.applicationNotices}</Text>
                        <Switch value={farmerPreferences.application_updates} onValueChange={(value) => setFarmerPreferences((current) => ({ ...current, application_updates: value }))} />
                      </View>
                      <View style={styles.row}>
                        <Text style={styles.notice}>{copy.repaymentNotices}</Text>
                        <Switch value={farmerPreferences.repayment_reminders} onValueChange={(value) => setFarmerPreferences((current) => ({ ...current, repayment_reminders: value }))} />
                      </View>
                      <View style={styles.row}>
                        <Text style={styles.notice}>{copy.invitationNotices}</Text>
                        <Switch value={farmerPreferences.invitation_updates} onValueChange={(value) => setFarmerPreferences((current) => ({ ...current, invitation_updates: value }))} />
                      </View>
                      <Pressable
                        style={styles.secondaryButton}
                        onPress={() => void supabase.rpc("save_own_farmer_notification_preferences", {
                          p_application_updates: farmerPreferences.application_updates,
                          p_repayment_reminders: farmerPreferences.repayment_reminders,
                          p_invitation_updates: farmerPreferences.invitation_updates,
                        }).then(({ error: preferenceError }) => {
                          if (preferenceError) setError("Unable to save notification preferences.");
                          else setNotice("Notification preferences saved.");
                        })}
                      >
                        <Text style={styles.secondaryButtonText}>{copy.savePreferences}</Text>
                      </Pressable>
                      {notifications.map((item) => (
                        <View key={item.id}>
                          <Text style={styles.notice}>{item.title}: {item.body}</Text>
                          {!item.read_at ? (
                            <Pressable
                              style={styles.secondaryButton}
                              onPress={() => void supabase.rpc("mark_farmer_notification_read", { p_notification_id: item.id }).then(() => loadWorkspace())}
                            >
                              <Text style={styles.secondaryButtonText}>{copy.markRead}</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      ))}
                      <Text style={styles.notice}>
                        {copy.offline}: {queueItems.filter((item) => item.status === "queued").length} pending, {queueItems.filter((item) => item.status === "failed").length} failed, {queueItems.filter((item) => item.status === "conflict").length} conflict. {copy.restartSafe}
                      </Text>
                      <Pressable style={styles.button} onPress={() => void syncQueue()}><Text style={styles.buttonText}>{copy.sync}</Text></Pressable>
                      <Pressable style={styles.secondaryButton} onPress={() => void retryFailedCaptures().then(() => syncQueue())}><Text style={styles.secondaryButtonText}>Retry failed sync</Text></Pressable>
                      {queueItems.filter((item) => item.status === "conflict").map((item) => (
                        <View key={item.id}>
                          <Text style={styles.error}>{item.lastError ?? copy.conflict}</Text>
                          <Text style={styles.notice}>{item.kind} · {item.payload.crop ?? item.payload.name ?? item.id}</Text>
                          <Pressable style={styles.secondaryButton} onPress={() => void keepServerConflict(item.id).then(() => { refreshQueue(); setNotice("The server record was kept. The local copy was discarded."); })}>
                            <Text style={styles.secondaryButtonText}>{copy.keepServer}</Text>
                          </Pressable>
                          <Pressable style={styles.button} onPress={() => void applyLocalConflict(item.id).then(() => syncQueue())}>
                            <Text style={styles.buttonText}>{copy.applyLocal}</Text>
                          </Pressable>
                        </View>
                      ))}
                    </>
                  ) : null}
                </>
              ) : null}

              {workspace === "lender" ? (
                <>
                  <Tabs
                    items={[
                      ["home", copy.lenderHome],
                      ["farmers", copy.farmers],
                      ["applications", copy.applications],
                      ["portfolio", copy.portfolio],
                      ["more", copy.more],
                    ]}
                    value={lenderTab}
                    onChange={(value) => setLenderTab(value as LenderTab)}
                  />
                  <Text style={styles.notice}>{copy.synthetic}</Text>
                  {lenderTab === "home" ? (
                    <Text style={styles.notice}>
                      Role {role}. {lenderFarmers.length} farmer(s). {portfolio.active} active loan(s). Outstanding {formatTzs(portfolio.outstanding, locale)}. {portfolio.overdue} overdue instalment(s).
                    </Text>
                  ) : null}
                  {lenderTab === "farmers" ? (
                    <>
                      {lenderFarmers.map((farmer) => (
                        <View key={String(farmer.id)}>
                          <Text style={styles.notice}>{String(farmer.full_name)} · {String(farmer.region)} · {String(farmer.primary_crop ?? "")}</Text>
                          {canRegisterFarmers(role) ? (
                            <Pressable style={styles.secondaryButton} onPress={() => void inviteFarmer(Number(farmer.id), String(farmer.phone ?? ""))}>
                              <Text style={styles.secondaryButtonText}>{copy.inviteFarmer}</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      ))}
                      {canRegisterFarmers(role) ? (
                        <>
                          <Field label={copy.fullName} value={newFarmerName} onChange={setNewFarmerName} />
                          <Field label={copy.phone} value={newFarmerPhone} onChange={setNewFarmerPhone} />
                          <Field label="Region" value={newFarmerRegion} onChange={setNewFarmerRegion} />
                          <Field label="District" value={newFarmerDistrict} onChange={setNewFarmerDistrict} />
                          <Field label="Village" value={newFarmerVillage} onChange={setNewFarmerVillage} />
                          <Field label="Farm size hectares" value={newFarmerSize} onChange={setNewFarmerSize} />
                          <Field label="Primary crop" value={newFarmerCrop} onChange={setNewFarmerCrop} />
                          <Pressable style={styles.button} onPress={() => void registerFieldFarmer()}><Text style={styles.buttonText}>{copy.registerFarmer}</Text></Pressable>
                        </>
                      ) : null}
                    </>
                  ) : null}
                  {lenderTab === "applications" ? (
                    <>
                      <Text style={styles.notice}>{copy.yieldNote} Underwriting yield notes stay hidden from farmers.</Text>
                      <Field label="Review comment" value={reviewComment} onChange={setReviewComment} />
                      {canDisburseLoans(role) ? <Field label={copy.loanStartDate} value={loanStartDate} onChange={setLoanStartDate} /> : null}
                      {lenderApplications.map((application) => (
                        <View key={String(application.id)}>
                          <Text style={styles.notice}>Application {String(application.id)} · {formatTzs(Number(application.loan_amount ?? 0), locale)} · {String(application.workflow_status)} · coverage {String(application.repayment_coverage ?? "n/a")}</Text>
                          {canReviewApplications(role) ? (
                            <>
                              <Pressable style={styles.button} onPress={() => void reviewApplication(Number(application.id), "APPROVED")}><Text style={styles.buttonText}>{copy.approve}</Text></Pressable>
                              <Pressable style={styles.secondaryButton} onPress={() => void reviewApplication(Number(application.id), "NEEDS_INFORMATION")}><Text style={styles.secondaryButtonText}>{copy.needsInformation}</Text></Pressable>
                              <Pressable style={styles.secondaryButton} onPress={() => void reviewApplication(Number(application.id), "REJECTED")}><Text style={styles.secondaryButtonText}>{copy.reject}</Text></Pressable>
                            </>
                          ) : null}
                          {canDisburseLoans(role) && String(application.workflow_status) === "APPROVED" ? (
                            <Pressable style={styles.button} onPress={() => void disburseApplication(Number(application.id))}><Text style={styles.buttonText}>{copy.authoriseLoan}</Text></Pressable>
                          ) : null}
                        </View>
                      ))}
                    </>
                  ) : null}
                  {lenderTab === "portfolio" ? (
                    <>
                      {lenderLoans.map((loan) => <Text key={String(loan.id)} style={styles.notice}>Loan {String(loan.id)} · {formatTzs(Number(loan.principal ?? 0), locale)} · {String(loan.status)}</Text>)}
                      {schedule.map((row) => (
                        <Pressable key={String(row.id)} style={styles.secondaryButton} onPress={() => setSelectedScheduleId(String(row.id))}>
                          <Text style={styles.secondaryButtonText}>{selectedScheduleId === String(row.id) ? "Selected: " : ""}Due {String(row.due_date)} · unpaid {formatTzs(Math.max(Number(row.amount_due) - Number(row.amount_paid), 0), locale)}</Text>
                        </Pressable>
                      ))}
                      {canRecordRepayments(role) ? (
                        <>
                          <Field label="Payment amount" value={paymentAmount} onChange={setPaymentAmount} />
                          <Pressable style={styles.button} onPress={() => void recordPayment()}><Text style={styles.buttonText}>{copy.repayments}</Text></Pressable>
                        </>
                      ) : <Text style={styles.notice}>Your role cannot record repayments.</Text>}
                    </>
                  ) : null}
                  {lenderTab === "more" ? (
                    <>
                      <Text style={styles.notice}>{canRecordFieldVisits(role) ? "You can capture field visits." : "Your role can view records."}</Text>
                      {canRecordFieldVisits(role) ? (
                        <>
                      <Field label="Field observation" value={visitNote} onChange={setVisitNote} />
                      <Field label="GPS" value={gps} onChange={setGps} />
                      <Pressable style={styles.secondaryButton} onPress={() => void captureGps()}><Text style={styles.secondaryButtonText}>{copy.captureGps}</Text></Pressable>
                      <Pressable style={styles.button} onPress={() => void saveFieldVisit()}><Text style={styles.buttonText}>{copy.saveVisit}</Text></Pressable>
                        </>
                      ) : null}
                      <Pressable style={styles.secondaryButton} onPress={() => void syncQueue()}><Text style={styles.secondaryButtonText}>{copy.sync}</Text></Pressable>
                      {queueItems.filter((item) => item.status === "conflict").map((item) => (
                        <View key={item.id}>
                          <Text style={styles.error}>{item.lastError ?? copy.conflict}</Text>
                          <Pressable style={styles.secondaryButton} onPress={() => void keepServerConflict(item.id).then(() => { refreshQueue(); setNotice("The server record was kept."); })}>
                            <Text style={styles.secondaryButtonText}>{copy.keepServer}</Text>
                          </Pressable>
                          <Pressable style={styles.button} onPress={() => void applyLocalConflict(item.id).then(() => syncQueue())}>
                            <Text style={styles.buttonText}>{copy.applyLocal}</Text>
                          </Pressable>
                        </View>
                      ))}
                      <Text style={styles.heading}>{copy.visitHistory}</Text>
                      {fieldVisits.map((visit) => (
                        <Text key={String(visit.id)} style={styles.notice}>{String(visit.kind)} · {String(visit.captured_at)} · {String(visit.note ?? "")}</Text>
                      ))}
                      <Text style={styles.heading}>{copy.organisationProfile}</Text>
                      <Text style={styles.notice}>{orgProfileName} · {orgProfileCountry}</Text>
                      {role === "ORG_ADMIN" ? (
                        <>
                          <Field label={copy.organisationName} value={orgProfileName} onChange={setOrgProfileName} />
                          <Field label={copy.country} value={orgProfileCountry} onChange={setOrgProfileCountry} />
                          <Pressable
                            style={styles.secondaryButton}
                            onPress={() => void supabase.rpc("update_organisation_profile", {
                              p_organisation_id: organisationId,
                              p_name: orgProfileName,
                              p_country: orgProfileCountry,
                            }).then(({ error: profileError }) => {
                              if (profileError) setError(profileError.message);
                              else {
                                setNotice("Organisation profile saved.");
                                void loadWorkspace();
                              }
                            })}
                          >
                            <Text style={styles.secondaryButtonText}>{copy.saveProfile}</Text>
                          </Pressable>
                        </>
                      ) : null}
                      <Text style={styles.heading}>{copy.notificationPreferences}</Text>
                      <View style={styles.row}>
                        <Text style={styles.notice}>{copy.applicationNotices}</Text>
                        <Switch value={organisationPreferences.application_updates} onValueChange={(value) => setOrganisationPreferences((current) => ({ ...current, application_updates: value }))} />
                      </View>
                      <View style={styles.row}>
                        <Text style={styles.notice}>{copy.repaymentNotices}</Text>
                        <Switch value={organisationPreferences.repayment_reminders} onValueChange={(value) => setOrganisationPreferences((current) => ({ ...current, repayment_reminders: value }))} />
                      </View>
                      <View style={styles.row}>
                        <Text style={styles.notice}>{copy.subscriptionNotices}</Text>
                        <Switch value={organisationPreferences.subscription_notices} onValueChange={(value) => setOrganisationPreferences((current) => ({ ...current, subscription_notices: value }))} />
                      </View>
                      <Pressable
                        style={styles.secondaryButton}
                        onPress={() => void supabase.rpc("save_own_organisation_notification_preferences", {
                          p_application_updates: organisationPreferences.application_updates,
                          p_repayment_reminders: organisationPreferences.repayment_reminders,
                          p_subscription_notices: organisationPreferences.subscription_notices,
                        }).then(({ error: preferenceError }) => {
                          if (preferenceError) setError("Unable to save notification preferences.");
                          else setNotice("Notification preferences saved.");
                        })}
                      >
                        <Text style={styles.secondaryButtonText}>{copy.savePreferences}</Text>
                      </Pressable>
                      {organisationNotifications.map((item) => (
                        <View key={item.id}>
                          <Text style={styles.notice}>{item.title}: {item.body}</Text>
                          {!item.read_at ? (
                            <Pressable
                              style={styles.secondaryButton}
                              onPress={() => void supabase.rpc("mark_organisation_notification_read", { p_notification_id: item.id }).then(() => loadWorkspace())}
                            >
                              <Text style={styles.secondaryButtonText}>{copy.markRead}</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      ))}
                      <Text style={styles.heading}>{copy.team}</Text>
                      {members.map((member) => <Text key={String(member.user_id)} style={styles.notice}>{String(member.role)} · {String(member.status)}</Text>)}
                      <Text style={styles.heading}>{copy.billing}</Text>
                      {entitlements.slice(0, 6).map((item, index) => <Text key={`${item.feature_key}-${index}`} style={styles.notice}>{String(item.plan_id)} · {String(item.feature_key)} · {String(item.status)}</Text>)}
                      {role === "ORG_ADMIN" ? (
                        <>
                          {plans.map((plan) => (
                            <Pressable key={plan.plan_id} style={styles.secondaryButton} onPress={() => setPlanId(plan.plan_id)}>
                              <Text style={styles.secondaryButtonText}>{planId === plan.plan_id ? "Selected: " : ""}{plan.name}</Text>
                            </Pressable>
                          ))}
                          <Pressable
                            style={styles.secondaryButton}
                            onPress={() => void supabase.rpc("select_organisation_plan", { p_organisation_id: organisationId, p_plan_id: planId }).then(({ error: planError }) => {
                              if (planError) setError(planError.message);
                              else {
                                setNotice("Plan selected. No payment was recorded.");
                                void loadWorkspace();
                              }
                            })}
                          >
                            <Text style={styles.secondaryButtonText}>{copy.selectPlan}</Text>
                          </Pressable>
                          <Pressable
                            style={styles.secondaryButton}
                            onPress={() => void supabase.rpc("request_organisation_subscription_invoice", { p_organisation_id: organisationId }).then(({ error: invoiceError }) => {
                              if (invoiceError) setError(invoiceError.message);
                              else {
                                setNotice("Invoice requested. It stays open until a verified payment is recorded.");
                                void loadWorkspace();
                              }
                            })}
                          >
                            <Text style={styles.secondaryButtonText}>{copy.requestInvoice}</Text>
                          </Pressable>
                          <Pressable
                            style={styles.secondaryButton}
                            onPress={() => void supabase.rpc("cancel_organisation_subscription", { p_organisation_id: organisationId }).then(({ error: cancelError }) => {
                              if (cancelError) setError(cancelError.message);
                              else {
                                setNotice("Subscription cancelled. Loan records were not changed.");
                                void loadWorkspace();
                              }
                            })}
                          >
                            <Text style={styles.secondaryButtonText}>{copy.cancelSubscription}</Text>
                          </Pressable>
                          {invoices.map((invoice) => <Text key={String(invoice.id)} style={styles.notice}>{formatTzs(Number(invoice.amount_tzs ?? 0), locale)} · {String(invoice.status)}</Text>)}
                        </>
                      ) : <Text style={styles.notice}>{copy.billingHidden}</Text>}
                    </>
                  ) : null}
                </>
              ) : null}

              {workspace === "platform" ? <Text style={styles.notice}>Platform administration stays on the web app. Lender financial records are not shown here.</Text> : null}

              <Field label={copy.changePassword} value={newPassword} onChange={setNewPassword} secret />
              <Pressable
                style={styles.secondaryButton}
                onPress={() => void supabase.auth.updateUser({ password: newPassword }).then(({ error: passwordError }) => {
                  if (passwordError || newPassword.length < 8) setError("Unable to update your password. Use at least 8 characters.");
                  else {
                    setNewPassword("");
                    setNotice("Password updated.");
                  }
                })}
              >
                <Text style={styles.secondaryButtonText}>{copy.changePassword}</Text>
              </Pressable>
              <Pressable style={styles.button} onPress={() => void handleSignOut()}><Text style={styles.buttonText}>{copy.signOut}</Text></Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ label, value, onChange, secret }: { label: string; value: string; onChange: (value: string) => void; secret?: boolean }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={styles.input} value={value} onChangeText={onChange} secureTextEntry={secret} autoCapitalize="none" />
    </View>
  );
}

function Tabs({ items, value, onChange }: { items: Array<[string, string]>; value: string; onChange: (value: string) => void }) {
  return (
    <View style={styles.row}>
      {items.map(([key, label]) => (
        <Pressable key={key} style={[styles.chip, value === key && styles.chipActive]} onPress={() => onChange(key)}>
          <Text>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F3F7F4" },
  keyboard: { flex: 1 },
  content: { width: "100%", maxWidth: 440, alignSelf: "center", paddingHorizontal: 20, paddingVertical: 28 },
  tablet: { maxWidth: 860 },
  brand: { fontSize: 27, fontWeight: "800", color: "#173B2B", textAlign: "center" },
  tagline: { fontSize: 14, color: "#66756C", textAlign: "center", marginTop: 8, marginBottom: 16 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 20, padding: 20, borderWidth: 1, borderColor: "#E3EBE5" },
  heading: { fontSize: 22, fontWeight: "700", color: "#173B2B", marginBottom: 7 },
  muted: { color: "#718078", fontSize: 14, marginTop: 12 },
  label: { color: "#304B3C", fontWeight: "600", fontSize: 13, marginBottom: 8, marginTop: 12 },
  input: { height: 48, borderWidth: 1, borderColor: "#D9E3DC", borderRadius: 11, paddingHorizontal: 14, color: "#20372B", backgroundColor: "#FFFFFF" },
  button: { minHeight: 48, backgroundColor: "#16794B", borderRadius: 11, alignItems: "center", justifyContent: "center", marginTop: 14, paddingHorizontal: 12 },
  secondaryButton: { minHeight: 48, borderRadius: 11, alignItems: "center", justifyContent: "center", marginTop: 10, borderWidth: 1, borderColor: "#D9E3DC", paddingHorizontal: 12 },
  buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  secondaryButtonText: { color: "#173B2B", fontSize: 15, fontWeight: "700" },
  error: { color: "#B42318", fontSize: 13, marginTop: 12 },
  account: { color: "#173B2B", fontWeight: "600", fontSize: 15, marginTop: 5 },
  notice: { color: "#66756C", fontSize: 13, lineHeight: 20, marginTop: 10 },
  loadingScreen: { flex: 1, backgroundColor: "#F3F7F4", alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: { borderWidth: 1, borderColor: "#D9E3DC", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: "#F7F4EC" },
  chipActive: { backgroundColor: "#E5F2EA" },
});
