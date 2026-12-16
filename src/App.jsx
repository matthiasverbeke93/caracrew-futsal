import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import AccountChip from "./components/AccountChip";
import AttendanceTab from "./components/AttendanceTab";
import AuthModal from "./components/AuthModal";
import BugReportModal from "./components/BugReportModal";
import ClaimPlayerModal from "./components/ClaimPlayerModal";
import { useToast } from "./hooks/useToast.jsx";
import FormChip from "./components/FormChip";
import GameSidebar from "./components/GameSidebar";
import MobileTabBar from "./components/MobileTabBar";
import HeaderMoreMenu from "./components/HeaderMoreMenu";
import MyNextGamesTiles from "./components/MyNextGamesTiles";
import StatsDueCard from "./components/StatsDueCard";
import NewPasswordModal from "./components/NewPasswordModal";
import SeasonSwitcher from "./components/SeasonSwitcher";
import SelectedGamePanel from "./components/SelectedGamePanel";
import StatsTab from "./components/StatsTab";
import Tabs from "./components/Tabs";

// Heavy, rarely-first-seen overlays — split out of the initial bundle.
const AdminPanel = lazy(() => import("./components/AdminPanel"));
const GuideModal = lazy(() => import("./components/GuideModal"));
const PlayerProfileModal = lazy(() => import("./components/PlayerProfileModal"));
const SeasonOverviewPage = lazy(() => import("./components/SeasonOverviewPage"));
import { TEAM_NAME } from "./constants";
import { useAuthSession } from "./hooks/useAuthSession";
import { useFutsalData } from "./hooks/useFutsalData";
import { usePendingClaimsCount } from "./hooks/usePendingClaimsCount";
import { nextUpcomingGamesByCalendar } from "./utils/game";
import { useNow } from "./hooks/useMatchClock";
import { getGoalkeeperSummary } from "./utils/goalkeeper";
import { statsEditScope } from "./utils/statsAccess";
import {
  DEFAULT_SEASON_SLUG,
  isSeasonSlug,
  readSeasonSlugFromSearch,
  seasonLabel,
} from "./seasons";

function readTeamStatsTab(searchParams) {
  return searchParams.get("team_stats") === "history" ? "history" : "current";
}

export default function App() {
  const { notify } = useToast();
  const {
    user,
    currentPlayer,
    isAdmin,
    isSignedIn,
    authLoading,
    myClaim,
    signIn,
    signUp,
    signOut,
    recovery,
    requestPasswordReset,
    updatePassword,
    dismissRecovery,
    submitClaim,
    cancelClaim,
    refreshClaim,
  } = useAuthSession();
  const [pendingClaimsCount, refreshPendingClaimsCount] = usePendingClaimsCount(isAdmin);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  // A dead reset link has nothing to recover with, so it opens the auth modal on the form
  // that gets a fresh one, with the reason on screen. Derived, not stored: `recovery` already
  // holds it, and clearing it happens on close.
  const authModalVisible = authModalOpen || !!recovery.error;
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [bugModalOpen, setBugModalOpen] = useState(false);
  // Phones show one column at a time (see .dashboard-layout[data-mobile-view] in CSS);
  // desktop ignores this and keeps sidebar + content side by side.
  const [mobileView, setMobileView] = useState("match");
  const [guideOpen, setGuideOpen] = useState(
    () => new URLSearchParams(window.location.search).get("guide") === "1"
  );

  const [profilePlayerId, setProfilePlayerId] = useState(() =>
    new URLSearchParams(window.location.search).get("player")
  );

  const [seasonOverviewOpen, setSeasonOverviewOpen] = useState(() => {
    const sp = new URLSearchParams(window.location.search);
    return sp.has("team_stats") || sp.get("insights") === "1";
  });
  const [seasonOverviewTab, setSeasonOverviewTab] = useState(() =>
    readTeamStatsTab(new URLSearchParams(window.location.search))
  );

  const [seasonSlug, setSeasonSlug] = useState(() =>
    readSeasonSlugFromSearch(new URLSearchParams(window.location.search))
  );

  const openSeasonOverview = useCallback((tab = "current") => {
    const nextTab = tab === "history" ? "history" : "current";
    const url = new URL(window.location.href);
    url.searchParams.set("team_stats", nextTab);
    url.searchParams.delete("game");
    url.searchParams.delete("insights");
    window.history.pushState({}, "", url);
    setSeasonOverviewTab(nextTab);
    setSeasonOverviewOpen(true);
  }, []);

  const closeSeasonOverview = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("team_stats");
    url.searchParams.delete("insights");
    window.history.pushState({}, "", url);
    setSeasonOverviewOpen(false);
  }, []);

  const selectSeasonOverviewTab = useCallback((tab) => {
    const nextTab = tab === "history" ? "history" : "current";
    const url = new URL(window.location.href);
    url.searchParams.set("team_stats", nextTab);
    url.searchParams.delete("game");
    url.searchParams.delete("insights");
    window.history.pushState({}, "", url);
    setSeasonOverviewTab(nextTab);
    setSeasonOverviewOpen(true);
  }, []);

  /** `?guide=1` is the shareable link for the guide — see openGuide/closeGuide. */
  const openGuide = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("guide", "1");
    window.history.pushState({}, "", url);
    setGuideOpen(true);
  }, []);

  const closeGuide = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("guide");
    window.history.pushState({}, "", url);
    setGuideOpen(false);
  }, []);

  const openPlayer = useCallback((id) => {
    if (!id) return;
    const url = new URL(window.location.href);
    const hadOverview =
      url.searchParams.has("team_stats") || url.searchParams.get("insights") === "1";
    const overviewTab = readTeamStatsTab(url.searchParams);
    url.searchParams.set("player", id);
    if (hadOverview) {
      url.searchParams.set("team_stats", overviewTab);
      url.searchParams.delete("game");
      url.searchParams.delete("insights");
    }
    window.history.pushState({}, "", url);
    setProfilePlayerId(id);
  }, []);

  const closePlayer = useCallback(() => {
    const url = new URL(window.location.href);
    const hadOverview =
      url.searchParams.has("team_stats") || url.searchParams.get("insights") === "1";
    const overviewTab = readTeamStatsTab(url.searchParams);
    url.searchParams.delete("player");
    if (hadOverview) {
      url.searchParams.set("team_stats", overviewTab);
      url.searchParams.delete("game");
      url.searchParams.delete("insights");
    }
    window.history.pushState({}, "", url);
    setProfilePlayerId(null);
  }, []);

  useEffect(() => {
    const onPop = () => {
      const sp = new URLSearchParams(window.location.search);
      setProfilePlayerId(sp.get("player"));
      setGuideOpen(sp.get("guide") === "1");
      setSeasonOverviewOpen(
        sp.has("team_stats") || sp.get("insights") === "1"
      );
      setSeasonOverviewTab(readTeamStatsTab(sp));
      setSeasonSlug(readSeasonSlugFromSearch(sp));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.get("season")) {
      url.searchParams.set("season", DEFAULT_SEASON_SLUG);
      window.history.replaceState({}, "", url);
    }
  }, []);

  /** Legacy `?insights=1` opens the same page as team stats — normalize URL once. */
  useEffect(() => {
    const url = new URL(window.location.href);
    const hasLegacyInsights = url.searchParams.get("insights") === "1";
    const hasTeamStats = url.searchParams.has("team_stats");
    if (hasLegacyInsights || hasTeamStats) {
      url.searchParams.set("team_stats", readTeamStatsTab(url.searchParams));
      url.searchParams.delete("game");
      url.searchParams.delete("insights");
      window.history.replaceState({}, "", url);
    }
  }, []);

  const selectSeason = useCallback((slug) => {
    if (!isSeasonSlug(slug)) return;
    const url = new URL(window.location.href);
    url.searchParams.set("season", slug);
    url.searchParams.delete("game");
    window.history.pushState({}, "", url);
    setSeasonSlug(slug);
  }, []);

  const {
    games,
    sortedFilteredGames,
    loading,
    motmVotes,
    opponentStrengths,
    players,
    fixedPlayers,
    attendance,
    externalPlayerPool,
    selectedGameId,
    setSelectedGameId,
    selectedGame,
    tab,
    setTab,
    openGameStats,
    gameFilters,
    setGameFilters,
    gameStatusById,
    newGuestFirstName,
    setNewGuestFirstName,
    newGuestLastName,
    setNewGuestLastName,
    allGamePlayers,
    gameAttendance,
    gameStats,
    stats,
    selectedGameTotals,
    counts,
    saveAttendance,
    saveStat,
    saveFinalScore,
    submitMotmVote,
    addGuestPlayer,
    reloadAll,
  } = useFutsalData(seasonSlug, { currentPlayerId: currentPlayer?.id, isAdmin });

  const canEditAttendanceFor = useCallback(
    (playerId) => isSignedIn && (isAdmin || playerId === currentPlayer?.id),
    [isSignedIn, isAdmin, currentPlayer]
  );
  // "full" | "teammate" | "none" — teammates who were In may fill in each other's
  // goals/assists/keeper, not "Played" (utils/statsAccess.js).
  const statsScopeFor = useCallback(
    (playerId) =>
      isSignedIn
        ? statsEditScope(playerId, {
            isAdmin,
            currentPlayerId: currentPlayer?.id ?? null,
            gameAttendance,
          })
        : "none",
    [isSignedIn, isAdmin, currentPlayer, gameAttendance]
  );
  const canManageGame = isSignedIn && isAdmin;
  const canVote = isSignedIn;

  /**
   * "Do we have a goalie for this match?" — computed here because it needs the
   * roster flag, the fixture's RSVPs *and* its stats rows at once. Everyone,
   * guests included, is looked up in attendance and stats.
   */
  const keeperSummary = useMemo(
    () =>
      getGoalkeeperSummary(
        allGamePlayers,
        (player) =>
          gameAttendance.find((a) => a.player_id === player.id)?.status ?? null,
        (player) => !!gameStats.find((row) => row.player_id === player.id)?.kept_goal
      ),
    [allGamePlayers, gameAttendance, gameStats]
  );

  const claimedPlayerName = useMemo(() => {
    if (!myClaim) return null;
    return players.find((p) => p.id === myClaim.player_id)?.name || myClaim.player_id;
  }, [myClaim, players]);

  // Ticks each minute so tonight's match leaves the RSVP window at full-time by itself.
  const now = useNow(60_000);
  const nextAttendanceGames = useMemo(
    () => nextUpcomingGamesByCalendar(games, 3, now),
    [games, now]
  );

  const promotedNextGameIds = useMemo(() => {
    if (!currentPlayer) return new Set();
    return new Set(nextAttendanceGames.map((g) => g.id));
  }, [currentPlayer, nextAttendanceGames]);

  const sidebarNextAttendanceGames = useMemo(() => {
    if (promotedNextGameIds.size === 0) return nextAttendanceGames;
    return nextAttendanceGames.filter((g) => !promotedNextGameIds.has(g.id));
  }, [nextAttendanceGames, promotedNextGameIds]);

  const attendanceHighlightIds = useMemo(
    () => new Set(sidebarNextAttendanceGames.map((g) => g.id)),
    [sidebarNextAttendanceGames]
  );

  const showNextGamesTiles = !!currentPlayer && nextAttendanceGames.length > 0;

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    dismissRecovery();
  }, [dismissRecovery]);

  const showMobileView = useCallback(
    (view) => {
      if (seasonOverviewOpen) closeSeasonOverview();
      setMobileView(view);
      window.scrollTo({ top: 0 });
    },
    [seasonOverviewOpen, closeSeasonOverview]
  );

  const selectGameFromList = useCallback(
    (id) => {
      setSelectedGameId(id);
      if (mobileView !== "match") showMobileView("match");
    },
    [setSelectedGameId, mobileView, showMobileView]
  );

  useEffect(() => {
    if (adminPanelOpen && isAdmin) refreshPendingClaimsCount();
  }, [adminPanelOpen, isAdmin, refreshPendingClaimsCount]);

  return (
    <div className="app dashboard">
      <a href="#match-details" className="skip-link">
        Skip to match details
      </a>
      <header className="dashboard-header">
        <div className="dashboard-bar">
          <div className="dashboard-brand">
            <h1>{TEAM_NAME}</h1>
            <SeasonSwitcher seasonSlug={seasonSlug} onSelect={selectSeason} />
            <FormChip games={games} />
          </div>
          <div className="dashboard-bar-right">
            <nav className="dashboard-nav" aria-label="Team links">
              <button type="button" className="dashboard-nav-btn" onClick={() => openSeasonOverview()}>
                Stats
              </button>
              <a
                className="dashboard-nav-link"
                href="https://www.lzvcup.be/teams/detail/742"
                target="_blank"
                rel="noopener noreferrer"
              >
                LZV Cup ↗
              </a>
              <HeaderMoreMenu onGuide={openGuide} onBug={() => setBugModalOpen(true)} />
            </nav>
            <AccountChip
              user={user}
              currentPlayer={currentPlayer}
              isAdmin={isAdmin}
              authLoading={authLoading}
              onSignInClick={() => setAuthModalOpen(true)}
              onSignOut={signOut}
              onAdminClick={isAdmin ? () => setAdminPanelOpen(true) : null}
              pendingClaimsCount={pendingClaimsCount}
            />
          </div>
        </div>
      </header>

      {isSignedIn && !currentPlayer && (
        <section className={`auth-banner claim-banner status-${myClaim?.status || "none"}`}>
          {!myClaim && (
            <>
              <span>You're signed in but not linked to a player yet.</span>
              <button
                type="button"
                className="auth-banner-btn"
                onClick={() => setClaimModalOpen(true)}
              >
                Claim your player
              </button>
            </>
          )}
          {myClaim?.status === "pending" && (
            <>
              <span>
                Claim for <strong>{claimedPlayerName}</strong> is awaiting admin approval.
              </span>
              <button
                type="button"
                className="auth-banner-btn ghost"
                onClick={async () => {
                  const res = await cancelClaim();
                  // Every other write surfaces its failure as a toast; this one
                  // used to fail silently, leaving the banner unchanged with no
                  // explanation.
                  if (res?.error) {
                    console.error(res.error);
                    notify("Couldn't cancel the claim — check your connection and try again.", "error");
                  }
                }}
              >
                Cancel
              </button>
            </>
          )}
          {myClaim?.status === "rejected" && (
            <>
              <span>
                Your claim for <strong>{claimedPlayerName}</strong> was rejected.
                {myClaim.message ? ` (${myClaim.message})` : ""}
              </span>
              <button
                type="button"
                className="auth-banner-btn"
                onClick={() => setClaimModalOpen(true)}
              >
                Try another
              </button>
            </>
          )}
          {myClaim?.status === "cancelled" && (
            <>
              <span>You cancelled your previous claim.</span>
              <button
                type="button"
                className="auth-banner-btn"
                onClick={() => setClaimModalOpen(true)}
              >
                Claim again
              </button>
            </>
          )}
        </section>
      )}

      <main
        className={`layout dashboard-layout${seasonOverviewOpen ? " layout--full" : ""}`}
        data-mobile-view={mobileView}
      >
        {!seasonOverviewOpen && (
        <GameSidebar
          games={sortedFilteredGames}
          attendanceHighlightIds={attendanceHighlightIds}
          attendance={attendance}
          gameStatusById={gameStatusById}
          gameFilters={gameFilters}
          onFiltersChange={setGameFilters}
          selectedGameId={selectedGameId}
          onSelectGame={selectGameFromList}
          loading={loading}
          opponentStrengths={opponentStrengths}
          seasonSlug={seasonSlug}
          currentPlayerId={currentPlayer?.id ?? null}
          nextAttendanceGames={sidebarNextAttendanceGames}
          motmVotes={motmVotes}
          voterUserId={user?.id ?? null}
          mobileView={mobileView}
        />
        )}

        <section className="content" id="match-details">
          {loading && (
            <div className="content-skeleton panel" aria-busy="true">
              <div className="skeleton-line lg" />
              <div className="skeleton-line" />
              <div className="skeleton-line" />
              <div className="skeleton-grid">
                <div className="skeleton-block" />
                <div className="skeleton-block" />
                <div className="skeleton-block" />
              </div>
            </div>
          )}

          {!loading && seasonOverviewOpen && (
            <Suspense fallback={<div className="panel content-empty">Loading…</div>}>
              <SeasonOverviewPage
                games={games}
                players={players}
                attendance={attendance}
                stats={stats}
                motmVotes={motmVotes}
                opponentStrengths={opponentStrengths}
                seasonSlug={seasonSlug}
                seasonLabel={seasonLabel(seasonSlug)}
                activeOverviewTab={seasonOverviewTab}
                onOverviewTabChange={selectSeasonOverviewTab}
                onBack={closeSeasonOverview}
                onOpenPlayer={openPlayer}
              />
            </Suspense>
          )}

          {!loading && !seasonOverviewOpen && currentPlayer && (
            <StatsDueCard
              games={games}
              attendance={attendance}
              stats={stats}
              currentPlayer={currentPlayer}
              hideForGameId={tab === "stats" ? selectedGameId : null}
              onOpen={(id) => {
                openGameStats(id);
                if (mobileView !== "match") showMobileView("match");
              }}
            />
          )}

          {!loading && !seasonOverviewOpen && showNextGamesTiles && (
            <MyNextGamesTiles
              games={games}
              attendance={attendance}
              currentPlayer={currentPlayer}
              gameStatusById={gameStatusById}
              selectedGameId={selectedGameId}
              onJumpToGame={(id) => setSelectedGameId(id)}
              onMarkAttendance={(gameId, status) =>
                saveAttendance(currentPlayer.id, status, gameId)
              }
            />
          )}

          {!loading && !seasonOverviewOpen && selectedGame && (
            <>
              <SelectedGamePanel
                selectedGame={selectedGame}
                counts={counts}
                keeperSummary={keeperSummary}
                allGames={games}
                fixedPlayers={fixedPlayers}
                gameAttendance={gameAttendance}
                gameStats={gameStats}
                opponentStrengths={opponentStrengths}
                seasonSlug={seasonSlug}
                saveFinalScore={saveFinalScore}
                canManageGame={canManageGame}
                showAttendanceSummary={tab === "attendance"}
              />

              <section className="panel match-detail-panel" aria-label="Match workspace">
                <Tabs activeTab={tab} onTabChange={setTab} />

                {tab === "attendance" && (
                  <AttendanceTab
                    allGamePlayers={allGamePlayers}
                    externalPlayerPool={externalPlayerPool}
                    newGuestFirstName={newGuestFirstName}
                    setNewGuestFirstName={setNewGuestFirstName}
                    newGuestLastName={newGuestLastName}
                    setNewGuestLastName={setNewGuestLastName}
                    addGuestPlayer={addGuestPlayer}
                    gameAttendance={gameAttendance}
                    saveAttendance={saveAttendance}
                    onOpenPlayer={openPlayer}
                    selectedGame={selectedGame}
                    allGames={games}
                    playingCount={counts.playing}
                    canEditAttendanceFor={canEditAttendanceFor}
                    canManageGame={canManageGame}
                    isSignedIn={isSignedIn}
                    onRequestSignIn={() => setAuthModalOpen(true)}
                  />
                )}

                {tab === "stats" && (
                  <StatsTab
                    key={selectedGame.id}
                    allGamePlayers={allGamePlayers}
                    selectedGame={selectedGame}
                    gameStats={gameStats}
                    gameAttendance={gameAttendance}
                    selectedGameTotals={selectedGameTotals}
                    saveStat={saveStat}
                    motmVotes={motmVotes}
                    submitMotmVote={submitMotmVote}
                    onOpenPlayer={openPlayer}
                    statsScopeFor={statsScopeFor}
                    canManageGame={canManageGame}
                    canVote={canVote}
                    voterUserId={user?.id ?? null}
                  />
                )}
              </section>
            </>
          )}

          {!loading && !seasonOverviewOpen && !selectedGame && (
            <div className="panel content-empty">
              {games.length === 0 ? (
                <>
                  <p>
                    No fixtures loaded for <strong>{seasonLabel(seasonSlug)}</strong>. Add rows in
                    Supabase <code>games</code> with <code>season_slug = &apos;{seasonSlug}&apos;</code>
                    , or switch season above.
                  </p>
                </>
              ) : (
                <p>No game selected yet. Choose a match in the sidebar.</p>
              )}
            </div>
          )}
        </section>
      </main>

      <MobileTabBar
        active={seasonOverviewOpen ? "stats" : mobileView}
        onMatch={() => showMobileView("match")}
        onFixtures={() => showMobileView("fixtures")}
        onStats={() => {
          openSeasonOverview();
          window.scrollTo({ top: 0 });
        }}
        onGuide={openGuide}
        onBug={() => setBugModalOpen(true)}
      />

      {profilePlayerId && (
        <Suspense fallback={null}>
          <PlayerProfileModal
            playerId={profilePlayerId}
            onClose={closePlayer}
            games={games}
            attendance={attendance}
            stats={stats}
            players={players}
            motmVotes={motmVotes}
          />
        </Suspense>
      )}

      {authModalVisible && (
        <AuthModal
          onClose={closeAuthModal}
          signIn={signIn}
          signUp={signUp}
          requestPasswordReset={requestPasswordReset}
          initialMode={recovery.error ? "forgot" : "sign_in"}
          initialError={recovery.error}
        />
      )}

      {recovery.active && (
        <NewPasswordModal onDismiss={dismissRecovery} updatePassword={updatePassword} />
      )}

      <ClaimPlayerModal
        open={claimModalOpen}
        onClose={() => setClaimModalOpen(false)}
        onSubmit={submitClaim}
      />

      {guideOpen && (
        <Suspense fallback={null}>
          <GuideModal onClose={closeGuide} />
        </Suspense>
      )}

      {bugModalOpen && (
        <BugReportModal
          onClose={() => setBugModalOpen(false)}
          user={user}
          currentPlayer={currentPlayer}
          seasonSlug={seasonSlug}
        />
      )}

      {adminPanelOpen && (
        <Suspense fallback={null}>
          <AdminPanel
            open={adminPanelOpen}
            onClose={() => setAdminPanelOpen(false)}
            onChanged={() => {
              refreshClaim();
              reloadAll();
              refreshPendingClaimsCount();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}