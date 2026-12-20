import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import * as Location from "expo-location";
import { supabase } from "./src/lib/supabase";
import { resolveMobileAccountDestination } from "./src/lib/account-routing";
import {
  canRecordRepayments,
  canRegisterFarmers,
  canReviewApplications,
} from "./src/lib/permissions";
import {
  enqueueOfflineCapture,
  listOfflineCaptures,
  loadOfflineCaptures,
  syncOfflineCaptures,
} from "./src/lib/offline-queue";
import { supabaseConfigured } from "./src/lib/supabase";

type Workspace = "login" | "platform" | "lender" | "farmer" | "onboarding";

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [error, setError] = useState("");
  const [workspace, setWorkspace] = useState<Workspace>("login");
  const [role, setRole] = useState<string | null>(null);
  const [summary, setSummary] = useState("Sign in to open your workspace.");
  const [farmerName, setFarmerName] = useState("");
  const [visitNote, setVisitNote] = useState("");
  const [gps, setGps] = useState("");
  const [invitations, setInvitations] = useState<
    Array<{ invitation_id: string; organisation_name: string }>
  >([]);
  const [linkedLenders, setLinkedLenders] = useState<
    Array<{ organisation_id: string; organisation_name: string }>
  >([]);
  const [applicationAmount, setApplicationAmount] = useState("");
  const [applicationTerm, setApplicationTerm] = useState("");
  const [applicationRate, setApplicationRate] = useState("");
  const [applicationPurpose, setApplicationPurpose] = useState("");
  const [applicationRevenue, setApplicationRevenue] = useState("");
  const [applicationExpenses, setApplicationExpenses] = useState("");
  const [selectedLender, setSelectedLender] = useState("");
  const [plantingMonth, setPlantingMonth] = useState("");
  const [harvestDate, setHarvestDate] = useState("");
  const [saleDate, setSaleDate] = useState("");
  const [cropName, setCropName] = useState("");

  useEffect(() => {
    let mounted = true;

    void loadOfflineCaptures();

    if (!supabaseConfigured) {
      setError("Sign-in is unavailable until the Supabase public configuration is provided.");
      setCheckingSession(false);
      return;
    }

    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!mounted) return;
      if (sessionError) {
        setError("Unable to restore your session. Please sign in again.");
      }
      setSession(data.session);
      setCheckingSession(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (mounted) setSession(newSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session) {
      setWorkspace("login");
      setRole(null);
      return;
    }

    void loadWorkspace();
  }, [session]);

  async function loadWorkspace() {
    if (!session) {
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [{ data: isPlatformAdmin }, membershipResult, farmerResult] =
        await Promise.all([
          supabase.rpc("is_platform_admin"),
          supabase
            .from("organisation_members")
            .select("organisation_id, role, status")
            .eq("user_id", session.user.id)
            .eq("status", "ACTIVE")
            .limit(1),
          supabase.from("farmer_accounts").select("id, full_name").maybeSingle(),
        ]);

      const membership = membershipResult.data?.[0] ?? null;
      const destination = resolveMobileAccountDestination({
        isAuthenticated: true,
        isPlatformAdmin: Boolean(isPlatformAdmin),
        hasActiveOrganisationMembership: Boolean(membership),
        hasFarmerAccount: Boolean(farmerResult.data),
      });

      setRole(membership?.role ?? null);
      setWorkspace(destination === "application" ? "onboarding" : destination);

      if (destination === "farmer") {
        const [
          { data: loans },
          { data: passport },
          { data: pendingInvitations },
          { data: linkedRecords },
        ] = await Promise.all([
          supabase.rpc("get_farmer_portal_loans"),
          supabase.rpc("get_farmer_credit_passport"),
          supabase.rpc("list_my_farmer_invitations"),
          supabase.rpc("list_my_linked_farmer_records"),
        ]);
        setInvitations(Array.isArray(pendingInvitations) ? pendingInvitations : []);
        const links = Array.isArray(linkedRecords) ? linkedRecords : [];
        setLinkedLenders(links);
        setSelectedLender((current) => current || links[0]?.organisation_id || "");
        setSummary(
          `${farmerResult.data?.full_name ?? "Farmer"} · ${
            Array.isArray(loans) ? loans.length : 0
          } authorised loan(s) · ${
            Array.isArray(passport) ? passport.length : 0
          } passport organisation(s)`,
        );
      } else if (destination === "lender") {
        const { data: farmers } = await supabase
          .from("farmers")
          .select("id, status")
          .limit(50);
        setSummary(
          `${membership?.role ?? "Staff"} workspace · ${
            farmers?.length ?? 0
          } farmer record(s)`,
        );
      } else if (destination === "platform") {
        setSummary(
          "Platform administration is available. Lender financial records stay hidden unless you also have a membership.",
        );
      } else {
        setSummary("Choose farmer registration or organisation access on the web app.");
      }
    } catch {
      setError("Unable to load this workspace. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignIn() {
    if (!email.trim() || !password) {
      setError("Enter your email address and password.");
      return;
    }

    setLoading(true);
    setError("");

    if (!supabaseConfigured) {
      setError("Sign-in is unavailable until the Supabase public configuration is provided.");
      return;
    }

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError("Sign-in failed. Check your credentials and try again.");
      }
    } catch {
      setError("Unable to sign in. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    setLoading(true);
    setError("");
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        setError("Unable to sign out. Please try again.");
      }
    } catch {
      setError("A connection error occurred while signing out.");
    } finally {
      setLoading(false);
    }
  }

  async function registerFarmerAccount() {
    if (!farmerName.trim()) {
      setError("Enter the farmer's full name.");
      return;
    }

    setLoading(true);
    const { error: registerError } = await supabase.rpc("register_farmer_account", {
      p_full_name: farmerName.trim(),
      p_phone: null,
      p_preferred_language: "en",
    });
    setLoading(false);

    if (registerError) {
      setError("Unable to create the farmer account.");
      return;
    }

    await loadWorkspace();
  }

  async function respondToInvitation(invitationId: string, decision: "APPROVED" | "REJECTED") {
    setError("");
    const { error: invitationError } = await supabase.rpc("respond_to_bound_farmer_invitation", {
      p_invitation_id: invitationId,
      p_decision: decision,
      p_scopes: [
        "PROFILE",
        "FARM_DETAILS",
        "APPLICATION_STATUS",
        "LOAN_DETAILS",
        "REPAYMENT_HISTORY",
        "CREDIT_PASSPORT",
      ],
    });

    if (invitationError) {
      setError("Unable to respond to this invitation.");
      return;
    }

    await loadWorkspace();
  }

  async function submitFarmerApplication() {
    if (!selectedLender) {
      setError("Approve a lender invitation before submitting an application.");
      return;
    }

    setLoading(true);
    setError("");
    const { error: applicationError } = await supabase.rpc("submit_own_loan_application", {
      p_organisation_id: selectedLender,
      p_loan_amount: Number(applicationAmount),
      p_term_months: Number(applicationTerm),
      p_interest_rate: Number(applicationRate),
      p_expected_revenue: Number(applicationRevenue),
      p_total_expenses: Number(applicationExpenses),
      p_loan_purpose: applicationPurpose.trim(),
      p_season: null,
      p_notes: "Submitted from the mobile farmer portal",
    });
    setLoading(false);

    if (applicationError) {
      setError("Unable to submit this application. Check the figures and the lender link.");
      return;
    }

    setApplicationAmount("");
    setApplicationPurpose("");
    setSummary("Application submitted. A yield estimate is not a repayment decision.");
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

  async function captureSeasonalRecord() {
    await enqueueOfflineCapture({
      id: `season-${Date.now()}`,
      kind: "farmer_note",
      payload: {
        crop: cropName.trim(),
        plantingMonth: plantingMonth.trim(),
        harvestDate: harvestDate.trim(),
        saleDate: saleDate.trim(),
        gps: gps.trim() || "GPS unavailable",
        dateBasis: "ESTIMATED",
      },
      createdAt: new Date().toISOString(),
    });
    setSummary(`${listOfflineCaptures().length} offline capture(s) waiting to sync. Seasonal dates stay estimated until confirmed.`);
  }

  async function captureFieldVisit() {
    await enqueueOfflineCapture({
      id: `visit-${Date.now()}`,
      kind: "field_visit",
      payload: {
        note: visitNote.trim(),
        gps: gps.trim() || "GPS unavailable",
      },
      createdAt: new Date().toISOString(),
    });
    setVisitNote("");
    setSummary(`${listOfflineCaptures().length} offline capture(s) waiting to sync.`);
  }

  async function syncCaptures() {
    if (!session) {
      setError("Sign in before synchronising field captures.");
      return;
    }

    const { data: membership } = await supabase
      .from("organisation_members")
      .select("organisation_id")
      .eq("user_id", session.user.id)
      .eq("status", "ACTIVE")
      .limit(1)
      .maybeSingle();

    if (!membership?.organisation_id) {
      setError("An active organisation membership is required to synchronise field captures.");
      return;
    }

    const result = await syncOfflineCaptures(async (item) => {
      const { error: uploadError } = await supabase.rpc("record_field_capture", {
        p_organisation_id: membership.organisation_id,
        p_client_id: item.id,
        p_kind: item.kind,
        p_payload: item.payload,
        p_captured_at: item.createdAt,
      });

      if (uploadError) {
        throw new Error(uploadError.message);
      }
    });

    setSummary(
      `${result.accepted} capture(s) accepted. ${result.remaining} still waiting. Newer server records are not overwritten.`,
    );
  }

  const lenderActions = useMemo(
    () => ({
      review: canReviewApplications(role),
      register: canRegisterFarmers(role),
      repay: canRecordRepayments(role),
    }),
    [role],
  );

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
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.brandMark}>
            <Text style={styles.brandInitial}>A</Text>
          </View>
          <Text style={styles.brand}>AgriCredit Pro</Text>
          <Text style={styles.tagline}>
            Agricultural lending, wherever work takes you.
          </Text>

          {session ? (
            <View style={styles.card}>
              <Text style={styles.heading}>
                {workspace === "farmer"
                  ? "Farmer portal"
                  : workspace === "lender"
                    ? "Lender workspace"
                    : workspace === "platform"
                      ? "Platform administration"
                      : "Account setup"}
              </Text>
              <Text style={styles.account}>{session.user.email}</Text>
              <Text style={styles.notice}>{summary}</Text>

              {workspace === "onboarding" && (
                <>
                  <Text style={styles.label}>Farmer full name</Text>
                  <TextInput
                    style={styles.input}
                    value={farmerName}
                    onChangeText={setFarmerName}
                    placeholder="Independent farmer name"
                  />
                  <Pressable style={styles.button} onPress={() => void registerFarmerAccount()}>
                    <Text style={styles.buttonText}>Create farmer account</Text>
                  </Pressable>
                </>
              )}

              {workspace === "lender" && (
                <>
                  <Text style={styles.notice}>
                    {lenderActions.register
                      ? "You can register farmers and capture field visits."
                      : "Your role can view records but cannot register farmers."}
                    {lenderActions.review
                      ? " Application review is available."
                      : ""}
                    {lenderActions.repay
                      ? " Repayment recording is available."
                      : ""}
                  </Text>
                  <Text style={styles.notice}>
                    Portfolio figures stay inside your organisation role. Offline field captures sync only after the server accepts them. Portfolio monitoring, including PAR30, stays on the lender workspace and is not shown to farmers.
                  </Text>
                  <Text style={styles.label}>Field visit note</Text>
                  <TextInput
                    style={styles.input}
                    value={visitNote}
                    onChangeText={setVisitNote}
                    placeholder="Crop condition, GPS notes"
                  />
                  <Text style={styles.label}>GPS coordinates</Text>
                  <TextInput
                    style={styles.input}
                    value={gps}
                    onChangeText={setGps}
                    placeholder="-8.9000, 33.4500"
                  />
                  <Pressable style={styles.secondaryButton} onPress={() => void captureGps()}>
                    <Text style={styles.secondaryButtonText}>Capture current GPS</Text>
                  </Pressable>
                  <Pressable style={styles.button} onPress={() => void captureFieldVisit()}>
                    <Text style={styles.buttonText}>Save offline field visit</Text>
                  </Pressable>
                  <Pressable style={styles.secondaryButton} onPress={() => void syncCaptures()}>
                    <Text style={styles.secondaryButtonText}>Sync offline captures</Text>
                  </Pressable>
                </>
              )}

              {workspace === "farmer" && (
                <>
                  <Text style={styles.notice}>
                    Loan amounts appear only with LOAN_DETAILS consent. Credit
                    Passport totals use authorised organisation links only.
                    A lender relationship starts only after you approve it.
                  </Text>
                  {invitations.map((invitation) => (
                    <View key={invitation.invitation_id} style={styles.card}>
                      <Text style={styles.heading}>{invitation.organisation_name}</Text>
                      <Text style={styles.notice}>
                        Review this request before sharing profile, farm, loan, or repayment information.
                      </Text>
                      <Pressable
                        style={styles.button}
                        onPress={() =>
                          void respondToInvitation(invitation.invitation_id, "APPROVED")
                        }
                      >
                        <Text style={styles.buttonText}>Approve invitation</Text>
                      </Pressable>
                      <Pressable
                        style={styles.secondaryButton}
                        onPress={() =>
                          void respondToInvitation(invitation.invitation_id, "REJECTED")
                        }
                      >
                        <Text style={styles.secondaryButtonText}>Reject invitation</Text>
                      </Pressable>
                    </View>
                  ))}
                  <Text style={styles.heading}>Apply to a linked lender</Text>
                  <Text style={styles.notice}>
                    Applications go only to a lender you have approved. The server
                    recalculates repayment coverage. A yield probability is not stored.
                  </Text>
                  {linkedLenders.map((lender) => (
                    <Pressable
                      key={lender.organisation_id}
                      style={styles.secondaryButton}
                      onPress={() => setSelectedLender(lender.organisation_id)}
                    >
                      <Text style={styles.secondaryButtonText}>
                        {selectedLender === lender.organisation_id ? "Selected: " : "Choose: "}
                        {lender.organisation_name}
                      </Text>
                    </Pressable>
                  ))}
                  <TextInput style={styles.input} value={applicationAmount} onChangeText={setApplicationAmount} placeholder="Requested amount" keyboardType="numeric" />
                  <TextInput style={styles.input} value={applicationTerm} onChangeText={setApplicationTerm} placeholder="Term in months" keyboardType="numeric" />
                  <TextInput style={styles.input} value={applicationRate} onChangeText={setApplicationRate} placeholder="Annual interest rate" keyboardType="numeric" />
                  <TextInput style={styles.input} value={applicationPurpose} onChangeText={setApplicationPurpose} placeholder="Loan purpose" />
                  <TextInput style={styles.input} value={applicationRevenue} onChangeText={setApplicationRevenue} placeholder="Expected gross revenue" keyboardType="numeric" />
                  <TextInput style={styles.input} value={applicationExpenses} onChangeText={setApplicationExpenses} placeholder="Production expenses" keyboardType="numeric" />
                  <Pressable style={styles.button} onPress={() => void submitFarmerApplication()}>
                    <Text style={styles.buttonText}>Submit application</Text>
                  </Pressable>
                  <Text style={styles.heading}>Seasonal repayment</Text>
                  <Text style={styles.notice}>
                    Record planting and harvest timing with your farm records. A repayment due before the expected sale is a timing risk. Estimated dates stay labelled until they are confirmed. Maelezo haya ni ya msimu: malipo kabla ya mauzo ni hatari ya muda.
                  </Text>
                  <TextInput style={styles.input} value={cropName} onChangeText={setCropName} placeholder="Crop, for example Mahindi" />
                  <TextInput style={styles.input} value={plantingMonth} onChangeText={setPlantingMonth} placeholder="Planting month 1-12" keyboardType="numeric" />
                  <TextInput style={styles.input} value={harvestDate} onChangeText={setHarvestDate} placeholder="Expected harvest date YYYY-MM-DD" />
                  <TextInput style={styles.input} value={saleDate} onChangeText={setSaleDate} placeholder="Expected sale date YYYY-MM-DD" />
                  <Pressable style={styles.secondaryButton} onPress={() => void captureSeasonalRecord()}>
                    <Text style={styles.secondaryButtonText}>Save seasonal dates offline</Text>
                  </Pressable>
                </>
              )}

              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}

              <Pressable
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleSignOut}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.buttonText}>Sign out</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.heading}>Welcome back</Text>
              <Text style={styles.muted}>
                Sign in with your AgriCredit Pro account.
              </Text>
              <Text style={styles.label}>Email address</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor="#89938D"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="emailAddress"
                editable={!loading}
              />
              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Enter your password"
                placeholderTextColor="#89938D"
                secureTextEntry
                autoCapitalize="none"
                textContentType="password"
                editable={!loading}
                onSubmitEditing={handleSignIn}
                returnKeyType="go"
              />
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <Pressable
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleSignIn}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.buttonText}>Sign in</Text>
                )}
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F3F7F4" },
  keyboard: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  brandMark: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: "#16794B",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 14,
  },
  brandInitial: { color: "#FFFFFF", fontSize: 30, fontWeight: "800" },
  brand: {
    fontSize: 27,
    fontWeight: "800",
    color: "#173B2B",
    textAlign: "center",
  },
  tagline: {
    fontSize: 14,
    color: "#66756C",
    textAlign: "center",
    marginTop: 8,
    marginBottom: 30,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: "#E3EBE5",
  },
  heading: {
    fontSize: 23,
    fontWeight: "700",
    color: "#173B2B",
    marginBottom: 7,
  },
  muted: { color: "#718078", fontSize: 14, marginBottom: 22 },
  label: {
    color: "#304B3C",
    fontWeight: "600",
    fontSize: 13,
    marginBottom: 8,
    marginTop: 15,
  },
  input: {
    height: 51,
    borderWidth: 1,
    borderColor: "#D9E3DC",
    borderRadius: 11,
    paddingHorizontal: 14,
    color: "#20372B",
    fontSize: 15,
    backgroundColor: "#FFFFFF",
  },
  button: {
    height: 52,
    backgroundColor: "#16794B",
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 25,
  },
  secondaryButton: {
    height: 52,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#D9E3DC",
  },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  secondaryButtonText: { color: "#173B2B", fontSize: 16, fontWeight: "700" },
  error: { color: "#B42318", fontSize: 13, marginTop: 14 },
  account: { color: "#173B2B", fontWeight: "600", fontSize: 15, marginTop: 5 },
  notice: { color: "#66756C", fontSize: 13, lineHeight: 20, marginTop: 18 },
  loadingScreen: {
    flex: 1,
    backgroundColor: "#F3F7F4",
    alignItems: "center",
    justifyContent: "center",
  },
});
