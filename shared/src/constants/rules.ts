// Every business-rule number from spec section 4 lives here.
// Values are defaults until confirmed (spec section 15, open decisions).

export const RULES = {
  booking: {
    approvalExpiryMinutes: 30,
    fullRefundHoursBefore: 6,
    partialRefundHoursBefore: 2,
    partialRefundPercent: 50,
    waitlistHoldMinutes: 10,
  },
  gameStatus: {
    atRiskHoursBefore: 3,
    rescueOpenSpotHoursBefore: 2,
  },
  rescue: {
    radiusKm: 5,
    maxSkillGap: 1,
    newPlayerScore: 75,
    invitesPerRound: 3,
    inviteTimeoutMinutes: 10,
    stopMinutesBeforeStart: 30,
  },
  checkIn: {
    opensMinutesBefore: 30,
    closesMinutesAfterStart: 15,
    maxDistanceMetres: 200,
  },
  reliability: {
    windowGames: 20,
    minCountedGames: 3,
    commitmentCutoffHours: 6,
  },
  court: {
    maxImages: 10,
  },
  wallet: {
    // Simulated money (BKG-5). Caps one "add money" request.
    maxTopUpPaise: 1_000_000,
  },
  analytics: {
    // The longest date range one analytics request may cover.
    maxRangeDays: 366,
  },
  pagination: {
    defaultLimit: 20,
  },
  timezone: 'Asia/Kolkata',
} as const;
