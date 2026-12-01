// ─── Event Name Registry ────────────────────────────────────────────
// Organized by feature namespace. Add new features as new enum groups.

export enum EventName {
  // ── Landing Page ──
  LANDING_PAGE = "landing_page.viewed",
  BUTTON_CLICKED = "landing_page.button_clicked",
  WAITLIST_GET_EARLY_ACCESS_BTN = "landing_page.waitlist_get_early_access",
  CLOSE_WAITLIST_MODEL_BTN = "landing_page.waitlist_modal_closed",
  JOIN_WAITLIST_BTN = "landing_page.waitlist_joined",
  STEP_INTO_SMARTER_SPENDING_BTN = "landing_page.step_into_smarter_spending",
  CHECK_MY_CARD_NOW_BTN = "landing_page.check_my_card_now",
  ANALYSE_FOR_BEST_VALUE_BTN = "landing_page.analyse_for_best_value",
  RECOMMEND_MY_BEST_CARD_BTN = "landing_page.recommend_my_best_card",
  SEE_IT_IN_ACTION_BTN = "landing_page.see_it_in_action",
  SEE_IT_IN_ACTION_SECTION_BTN = "landing_page.see_it_in_action_section",

  // ── Spend Optimizer ──
  SPEND_OPTIMIZER_VIEWED = "spend_optimizer.viewed",
  SPEND_OPTIMIZER_CARD_SELECTED = "spend_optimizer.card_selected",
  SPEND_OPTIMIZER_CARD_DESELECTED = "spend_optimizer.card_deselected",
  SPEND_OPTIMIZER_CATEGORY_CHANGED = "spend_optimizer.category_changed",
  SPEND_OPTIMIZER_AMOUNT_ENTERED = "spend_optimizer.amount_entered",
  SPEND_OPTIMIZER_MERCHANT_SELECTED = "spend_optimizer.merchant_selected",
  SPEND_OPTIMIZER_MODE_CHANGED = "spend_optimizer.transaction_mode_changed",
  SPEND_OPTIMIZER_FORM_SUBMITTED = "spend_optimizer.form_submitted",
  SPEND_OPTIMIZER_RESULT_VIEWED = "spend_optimizer.result_viewed",
  SPEND_OPTIMIZER_RESULT_CLOSED = "spend_optimizer.result_closed",
  SPEND_OPTIMIZER_BUY_VOUCHER_CLICKED = "spend_optimizer.buy_voucher_clicked",
  SPEND_OPTIMIZER_DIRECT_SWIPE_CLICKED = "spend_optimizer.direct_swipe_clicked",
  SPEND_OPTIMIZER_PORTAL_MODAL_SHOWN = "spend_optimizer.portal_savings_modal_shown",
  SPEND_OPTIMIZER_PORTAL_CONTINUE_MERCHANT = "spend_optimizer.portal_continue_to_merchant",
  SPEND_OPTIMIZER_PORTAL_OPEN_BANK = "spend_optimizer.portal_open_bank_portal",
  SPEND_OPTIMIZER_VOUCHER_INSTRUCTIONS_VIEWED = "spend_optimizer.voucher_instructions_viewed",
  SPEND_OPTIMIZER_ADD_CARD_CLICKED = "spend_optimizer.add_card_clicked",
  SPEND_OPTIMIZER_EDIT_INPUT_CLICKED = "spend_optimizer.edit_input_clicked",
  SPEND_OPTIMIZER_TAB_CHANGED = "spend_optimizer.tab_changed",

  // ── Home ──
  HOME_VIEWED = "home.viewed",
  HOME_ERROR_RETRY_CLICKED = "home.error_retry_clicked",
  HOME_WELCOME_SMART_SPENDING_CLICKED = "home.welcome_smart_spending_clicked",
  HOME_WELCOME_GET_PERSONALIZED_CARD_CLICKED = "home.welcome_get_personalized_card_clicked",
  HOME_WELCOME_CHECK_BEST_CARD_CLICKED = "home.welcome_check_best_card_clicked",
  HOME_RECOMMENDATION_CARD_APPLY_CLICKED = "home.recommendation_card_apply_clicked",
  HOME_QUICK_SPEND_SUBMITTED = "home.quick_spend_submitted",
  HOME_ADD_CARDS_CLICKED = "home.add_cards_clicked",
  HOME_REWARDS_CLICKED = "home.rewards_clicked",
  HOME_POINTS_CLICKED = "home.points_clicked",

  // ── Add-card modal (shared) ──
  ADD_CARD_MODAL_OPENED = "add_card.modal_opened",
  ADD_CARD_ADDED = "add_card.added",
  ADD_CARD_REMOVED = "add_card.removed",

  // ── Install App (PWA) ──
  INSTALL_APP_CTA_SHOWN = "install_app.cta_shown",
  INSTALL_APP_CTA_CLICKED = "install_app.cta_clicked",
  INSTALL_APP_CTA_DISMISSED = "install_app.cta_dismissed",
  INSTALL_APP_PROMPT_RESULT = "install_app.prompt_result",
  INSTALL_APP_INSTALLED = "install_app.installed",

  // ── Chat ──
  CHAT_SESSION_VIEWED = "chat.session_viewed",
  CHAT_MESSAGE_SENT = "chat.message_sent",
  CHAT_JOURNEY_ANSWER_SUBMITTED = "chat.journey_answer_submitted",
  CHAT_CATEGORY_SELECTED = "chat.category_selected",
  CHAT_RECOMMENDATION_REQUESTED = "chat.recommendation_requested",
  CHAT_RECOMMENDATION_RECEIVED = "chat.recommendation_received",
  CHAT_CONTINUE_JOURNEY_CLICKED = "chat.continue_journey_clicked",
  CHAT_SWITCH_CATEGORY_CLICKED = "chat.switch_category_clicked",
  CHAT_END_JOURNEY = "chat.end_journey",
  CHAT_CARD_WHY_THIS_CLICKED = "chat.card_why_this_clicked",
  CHAT_CARD_APPLY_CLICKED = "chat.card_apply_clicked",
  /** The "Apply for <card>" button under a follow-up reply was clicked. */
  CHAT_FOLLOWUP_APPLY_CLICKED = "chat.followup_apply_clicked",
  CHAT_CARD_DETAIL_APPLY_CLICKED = "chat.card_detail_apply_clicked",
  CHAT_SIDEBAR_NEW_CHAT_CLICKED = "chat.sidebar_new_chat_clicked",
  CHAT_SIDEBAR_SESSION_CLICKED = "chat.sidebar_session_clicked",
  CHAT_SIDEBAR_HOME_CLICKED = "chat.sidebar_home_clicked",

  // ── Redemption ──
  REDEMPTION_VIEWED = "redemption.viewed",
  REDEMPTION_CARD_SELECTED = "redemption.card_selected",
  REDEMPTION_POINTS_SUBMITTED = "redemption.points_submitted",
  REDEMPTION_RESULT_VIEWED = "redemption.result_viewed",
  REDEMPTION_HOW_TO_REDEEM_CLICKED = "redemption.how_to_redeem_clicked",
  REDEMPTION_REDEEM_NOW_CLICKED = "redemption.redeem_now_clicked",
  REDEMPTION_ADD_CARD_CLICKED = "redemption.add_card_clicked",

  // ── Card Info ──
  CARD_INFO_VIEWED = "card_info.viewed",
  CARD_INFO_CARD_SELECTED = "card_info.card_selected",
  CARD_INFO_SEARCH_SUBMITTED = "card_info.search_submitted",
  CARD_INFO_RESULT_VIEWED = "card_info.result_viewed",
  CARD_INFO_ADVISOR_POPUP_SHOWN = "card_info.advisor_popup_shown",
  CARD_INFO_ADVISOR_FIND_OUT_CLICKED = "card_info.advisor_find_out_clicked",
  CARD_INFO_ADVISOR_DISMISSED = "card_info.advisor_dismissed",

  // ── Sale Landing (merchant sale page) ──
  SALE_VIEWED = "sale_landing.viewed",
  SALE_CTA_CLICKED = "sale_landing.cta_clicked",
  SALE_CARD_SELECTED = "sale_landing.card_selected",
  SALE_BREAKDOWN_RESULT_VIEWED = "sale_landing.breakdown_result_viewed",
  SALE_SHOP_CLICKED = "sale_landing.shop_clicked",
  SALE_SAMPLE_OFFER_CLICKED = "sale_landing.sample_offer_clicked",

  // ── Campaign landing (/credit-card-offers/*) ──
  CAMPAIGN_VIEWED = "campaign.viewed",
  CAMPAIGN_APPLY_CLICKED = "campaign.apply_clicked",
  CAMPAIGN_CARD_SELECTED = "campaign.card_selected",
  CAMPAIGN_FAQ_OPENED = "campaign.faq_opened",
  CAMPAIGN_WHATSAPP_CLICKED = "campaign.whatsapp_clicked",
  CAMPAIGN_PICK_CARD_CLICKED = "campaign.pick_card_clicked",
  CAMPAIGN_SIGNIN_STARTED = "campaign.signin_started",
  CAMPAIGN_SIGNIN_COMPLETED = "campaign.signin_completed",

  // My rewards (campaign cashback). Server-side steps (application received,
  // approved, rejected, voucher issued) are sent from lib/campaign/claims.ts.
  CASHBACK_PAGE_VIEWED = "cashback.page_viewed",
  CASHBACK_VOUCHER_REVEALED = "cashback.voucher_revealed",
  CASHBACK_VOUCHER_COPIED = "cashback.voucher_copied",
  CASHBACK_VOUCHER_MARKED_USED = "cashback.voucher_marked_used",

  // Deals (live Cuelinks offers, on /deals and in the spend optimizer)
  DEALS_VIEWED = "deals.viewed",
  DEAL_CODE_COPIED = "deals.code_copied",
  DEAL_CLICKED = "deals.clicked",
  DEALS_STORE_OPENED = "deals.store_opened",

  // ── Sign Up (new customer) ──
  SIGNUP_PAGE_VIEWED = "signup.page_viewed",
  SIGNUP_USERNAME_CHECK_RESULT = "signup.username_check_result",
  SIGNUP_SUBMITTED = "signup.submitted",
  SIGNUP_SUCCEEDED = "signup.succeeded",
  SIGNUP_FAILED = "signup.failed",

  // ── Email Verify (after signup) ──
  EMAIL_VERIFY_PAGE_VIEWED = "email_verify.page_viewed",
  EMAIL_VERIFY_SUBMITTED = "email_verify.submitted",
  EMAIL_VERIFY_SUCCEEDED = "email_verify.succeeded",
  EMAIL_VERIFY_FAILED = "email_verify.failed",
  EMAIL_VERIFY_RESEND_CLICKED = "email_verify.resend_clicked",
  EMAIL_VERIFY_RESEND_SUCCEEDED = "email_verify.resend_succeeded",
  EMAIL_VERIFY_RESEND_FAILED = "email_verify.resend_failed",
  EMAIL_VERIFY_CHANGE_EMAIL_CLICKED = "email_verify.change_email_clicked",

  // ── Sign In (existing customer) ──
  SIGNIN_PAGE_VIEWED = "signin.page_viewed",
  SIGNIN_SUBMITTED = "signin.submitted",
  SIGNIN_SUCCEEDED = "signin.succeeded",
  SIGNIN_FAILED = "signin.failed",
  SIGNIN_GOOGLE_CLICKED = "signin.google_clicked",
  SIGNIN_MODAL_CLOSED = "signin.modal_closed",
  SIGNIN_SKIP_CLICKED = "signin.skip_clicked",

  // ── Forget / Change Password ──
  FORGET_PASSWORD_CLICKED = "forget_password.clicked",
  FORGET_PASSWORD_EMAIL_SENT = "forget_password.email_sent",
  FORGET_PASSWORD_EMAIL_FAILED = "forget_password.email_failed",
  CHANGE_PASSWORD_PAGE_VIEWED = "change_password.page_viewed",
  CHANGE_PASSWORD_SUBMITTED = "change_password.submitted",
  CHANGE_PASSWORD_SUCCEEDED = "change_password.succeeded",
  CHANGE_PASSWORD_FAILED = "change_password.failed",

  // ── WhatsApp Mobile OTP (login) ──
  WHATSAPP_OTP_SEND_CLICKED = "whatsapp_otp.send_clicked",
  WHATSAPP_OTP_SEND_SUCCEEDED = "whatsapp_otp.send_succeeded",
  WHATSAPP_OTP_SEND_FAILED = "whatsapp_otp.send_failed",
  WHATSAPP_OTP_VERIFY_CLICKED = "whatsapp_otp.verify_clicked",
  WHATSAPP_OTP_VERIFY_SUCCEEDED = "whatsapp_otp.verify_succeeded",
  WHATSAPP_OTP_VERIFY_FAILED = "whatsapp_otp.verify_failed",
  WHATSAPP_OTP_RESEND_CLICKED = "whatsapp_otp.resend_clicked",
  WHATSAPP_OTP_EDIT_PHONE_CLICKED = "whatsapp_otp.edit_phone_clicked",

  // ── Advisor profile (employment + income, asked on entering the AI Advisor) ──
  ADVISOR_PROFILE_PROMPT_SHOWN = "advisor_profile.prompt_shown",
  ADVISOR_PROFILE_SUBMITTED = "advisor_profile.submitted",
  ADVISOR_PROFILE_SUCCEEDED = "advisor_profile.succeeded",
  ADVISOR_PROFILE_FAILED = "advisor_profile.failed",

  // ── Profile completion (profile page) ──
  PROFILE_COMPLETION_VIEWED = "profile_completion.viewed",
  PROFILE_COMPLETION_SAVED = "profile_completion.saved",
}

// ─── Event Property Maps ────────────────────────────────────────────
// Each event gets its own property type. This enforces correct usage
// at the call site and makes Amplitude dashboards predictable.

interface BaseProperties {
  platform?: "desktop" | "mobile";
}

interface LandingPageProperties extends BaseProperties {
  name?: string;
  buttonName?: string;
  location?: string;
  path?: string;
  referrer?: string;
}

interface SpendOptimizerCardProperties extends BaseProperties {
  cardId: string;
  cardName: string;
  bankName: string;
  selectedCardCount: number;
}

interface SpendOptimizerCategoryProperties extends BaseProperties {
  category: string;
  previousCategory?: string;
}

interface SpendOptimizerAmountProperties extends BaseProperties {
  amount: number;
}

interface SpendOptimizerMerchantProperties extends BaseProperties {
  merchant: string;
}

interface SpendOptimizerModeProperties extends BaseProperties {
  transactionMode: "online" | "offline";
}

interface SpendOptimizerFormSubmittedProperties extends BaseProperties {
  category: string;
  amount: number;
  merchant: string;
  transactionMode: "online" | "offline";
  selectedCardCount: number;
}

interface SpendOptimizerResultViewedProperties extends BaseProperties {
  category: string;
  amount: number;
  merchant: string;
  transactionMode: "online" | "offline";
  bestCardName: string | null;
  bestCardSavings: number | null;
  totalCardsCompared: number;
}

interface SpendOptimizerActionProperties extends BaseProperties {
  cardId: string;
  cardName: string;
  isBestCard: boolean;
  category: string;
  amount: number;
  merchant: string;
  savingsAmount: number;
  /**
   * Swipe CTA only: whether the click opened the merchant's site or the
   * in-app merchant picker. Without it the funnel reads a picker open as an
   * outbound click. Absent on the voucher CTA, which always has a destination.
   */
  hasDestination?: boolean;
}

interface SpendOptimizerPortalProperties extends BaseProperties {
  merchant: string;
  action: "continue_merchant" | "open_bank_portal";
}

interface SpendOptimizerTabProperties extends BaseProperties {
  tab: string;
}

interface InstallAppProperties extends BaseProperties {
  installPlatform: "android" | "ios" | "in_app_browser" | "other";
  outcome?: "accepted" | "dismissed";
}

interface HomeViewedProperties extends BaseProperties {
  hasSpendData: boolean;
  hasRecommendations: boolean;
  walletCardCount: number;
}

interface HomeRewardsProperties extends BaseProperties {
  /** What the festive strip was showing when clicked. */
  state: "ready" | "coming" | "promo";
}

interface HomePointsProperties extends BaseProperties {
  cardName: string | null;
}

interface AddCardModalProperties extends BaseProperties {
  source: string;
}

interface AddCardChangeProperties extends BaseProperties {
  source: string;
  cardName: string;
}

interface HomeQuickSpendProperties extends BaseProperties {
  merchant: string | null;
  category: string | null;
  amount: number;
  /** Which home surface started the optimizer run. */
  source: "input" | "chip" | "cheat_sheet";
}

interface HomeRecommendationCardProperties extends BaseProperties {
  cardName: string;
  bankName: string;
}

interface ChatSessionViewedProperties extends BaseProperties {
  sessionId: string;
  isNewSession: boolean;
}

interface ChatMessageSentProperties extends BaseProperties {
  /** "retry" is a re-send of a turn the partner never answered in time. */
  messageSource: "direct" | "journey" | "retry";
  messageLength: number;
}

interface ChatJourneyAnswerProperties extends BaseProperties {
  questionId: string;
  questionType: string;
  category: string;
}

interface ChatCategorySelectedProperties extends BaseProperties {
  category: string;
}

interface ChatRecommendationProperties extends BaseProperties {
  category: string;
  action: string;
}

interface ChatCardActionProperties extends BaseProperties {
  cardName: string;
}

interface ChatSidebarSessionProperties extends BaseProperties {
  sessionId: string;
}

interface RedemptionCardSelectedProperties extends BaseProperties {
  cardName: string;
}

interface RedemptionPointsSubmittedProperties extends BaseProperties {
  cardName: string;
  points: number;
}

interface RedemptionResultViewedProperties extends BaseProperties {
  cardName: string;
  points: number;
  bestOption: string | null;
  bestValue: number | null;
  totalOptions: number;
}

interface RedemptionRedeemClickedProperties extends BaseProperties {
  cardName: string;
  optionTitle: string;
  category: string;
  totalValue: number;
  isBestOption: boolean;
}

interface CardInfoCardSelectedProperties extends BaseProperties {
  cardName: string;
  bankName: string;
}

interface CardInfoSearchProperties extends BaseProperties {
  cardName: string;
  bankName: string;
}

// ── Sale Landing ─────────────────────────────────────────────────────
// Pre-sign-in merchant sale funnel: page view → calculator engagement →
// conversion CTA (into sign-in) / outbound shop click.

interface CampaignViewedProperties extends BaseProperties {
  campaign: string;
}

interface CampaignCardProperties extends BaseProperties {
  campaign: string;
  cardSlug: string;
  /** Apply only: whether the visitor had to sign in first. */
  signedIn?: boolean;
}

interface CampaignFaqOpenedProperties extends BaseProperties {
  campaign: string;
  question: string;
}

interface CampaignWhatsappClickedProperties extends BaseProperties {
  campaign: string;
  source: string;
}

interface CashbackPageViewedProperties extends BaseProperties {
  claimCount: number;
}

interface CashbackVoucherProperties extends BaseProperties {
  campaign: string;
  cardSlug: string;
  amount: number;
  field?: "code" | "pin";
}

interface SaleViewedProperties extends BaseProperties {
  merchant: string;
  liveOfferCount?: number;
}

interface SaleCtaClickedProperties extends BaseProperties {
  /** Where on the page the CTA lives — "hero", "card-breakdown", "locked", "final". */
  source: string;
  merchant?: string;
}

interface SaleCardSelectedProperties extends BaseProperties {
  merchant: string;
  cardSlug: string;
  cardName: string;
  bankName: string;
}

interface SaleBreakdownResultViewedProperties extends BaseProperties {
  merchant: string;
  cardSlug: string;
  cardName: string;
  bankName: string;
  amount: number;
  bestRoute: string | null;
  bestSavings: number | null;
  routeCount: number;
}

interface SaleShopClickedProperties extends BaseProperties {
  merchant: string;
  /** Which shop CTA — e.g. "card-breakdown-flipkart". */
  source: string;
}

interface DealsViewedProperties extends BaseProperties {
  /** "deals" for the page, "optimizer" for the block. */
  surface: "deals" | "optimizer";
  merchantCount: number;
  dealCount: number;
}

interface DealsStoreOpenedProperties extends BaseProperties {
  merchant: string;
  dealCount: number;
  /** Where the store was opened from: the grid, "Ending soon" or "Best for your cards". */
  from: "grid" | "ending_soon" | "best_for_cards";
}

interface DealActionProperties extends BaseProperties {
  surface: "deals" | "optimizer" | "home";
  merchant: string;
  offerId: number;
  hasCode: boolean;
  /** The card we told them to pay with, when we had one. */
  cardId?: string;
}

interface SaleSampleOfferClickedProperties extends BaseProperties {
  merchant: string;
  bankName: string;
  offerTitle: string;
}

// ── Auth ─────────────────────────────────────────────────────────────
// Auth-funnel events. `method` distinguishes credentials/google/etc.,
// `reason` carries a normalized error code for failure events so the
// dashboard can break down drop-offs by cause.

type SignInMethod = "credentials" | "google" | "whatsapp_otp";

interface AuthBaseProperties extends BaseProperties {
  method?: SignInMethod;
}

interface SignupUsernameCheckProperties extends BaseProperties {
  available: boolean;
  reason?: string;
}

interface SignupSubmittedProperties extends BaseProperties {
  hasUsername: boolean;
  hasEmail: boolean;
}

interface AuthFailureProperties extends AuthBaseProperties {
  reason?: string;
}

interface EmailVerifyProperties extends BaseProperties {
  hasEmail: boolean;
}

interface ResendProperties extends BaseProperties {
  reason?: string;
}

interface ForgetPasswordProperties extends BaseProperties {
  reason?: string;
}

// ── WhatsApp Mobile OTP ──────────────────────────────────────────────

interface WhatsappOtpBaseProperties extends BaseProperties {
  phoneProvided?: boolean;
}

interface WhatsappOtpFailureProperties extends WhatsappOtpBaseProperties {
  reason?: string;
}

interface WhatsappOtpSendSuccessProperties extends WhatsappOtpBaseProperties {
  retryAfter?: number;
}

interface AdvisorProfileBaseProperties extends BaseProperties {
  source: "advisor_gate" | "profile_page";
}

interface AdvisorProfileSubmittedProperties extends AdvisorProfileBaseProperties {
  employmentType: string;
  hasSalaryRange: boolean;
}

interface AdvisorProfileFailedProperties extends AdvisorProfileBaseProperties {
  reason?: string;
}

interface ProfileCompletionProperties extends BaseProperties {
  missing: string[];
}

interface ProfileCompletionSavedProperties extends BaseProperties {
  field: "name" | "email";
}

// ─── Event → Properties Type Map ────────────────────────────────────
// This is the single source of truth. When you add a new event,
// add its property type here. The trackEvent function uses this
// to enforce correct properties per event at compile time.

export interface EventPropertiesMap {
  // Landing page
  [EventName.LANDING_PAGE]: LandingPageProperties;
  [EventName.BUTTON_CLICKED]: LandingPageProperties;
  [EventName.WAITLIST_GET_EARLY_ACCESS_BTN]: LandingPageProperties;
  [EventName.CLOSE_WAITLIST_MODEL_BTN]: LandingPageProperties;
  [EventName.JOIN_WAITLIST_BTN]: LandingPageProperties;
  [EventName.STEP_INTO_SMARTER_SPENDING_BTN]: LandingPageProperties;
  [EventName.CHECK_MY_CARD_NOW_BTN]: LandingPageProperties;
  [EventName.ANALYSE_FOR_BEST_VALUE_BTN]: LandingPageProperties;
  [EventName.RECOMMEND_MY_BEST_CARD_BTN]: LandingPageProperties;
  [EventName.SEE_IT_IN_ACTION_BTN]: LandingPageProperties;
  [EventName.SEE_IT_IN_ACTION_SECTION_BTN]: LandingPageProperties;

  // Spend Optimizer
  [EventName.SPEND_OPTIMIZER_VIEWED]: BaseProperties;
  [EventName.SPEND_OPTIMIZER_CARD_SELECTED]: SpendOptimizerCardProperties;
  [EventName.SPEND_OPTIMIZER_CARD_DESELECTED]: SpendOptimizerCardProperties;
  [EventName.SPEND_OPTIMIZER_CATEGORY_CHANGED]: SpendOptimizerCategoryProperties;
  [EventName.SPEND_OPTIMIZER_AMOUNT_ENTERED]: SpendOptimizerAmountProperties;
  [EventName.SPEND_OPTIMIZER_MERCHANT_SELECTED]: SpendOptimizerMerchantProperties;
  [EventName.SPEND_OPTIMIZER_MODE_CHANGED]: SpendOptimizerModeProperties;
  [EventName.SPEND_OPTIMIZER_FORM_SUBMITTED]: SpendOptimizerFormSubmittedProperties;
  [EventName.SPEND_OPTIMIZER_RESULT_VIEWED]: SpendOptimizerResultViewedProperties;
  [EventName.SPEND_OPTIMIZER_RESULT_CLOSED]: BaseProperties;
  [EventName.SPEND_OPTIMIZER_BUY_VOUCHER_CLICKED]: SpendOptimizerActionProperties;
  [EventName.SPEND_OPTIMIZER_DIRECT_SWIPE_CLICKED]: SpendOptimizerActionProperties;
  [EventName.SPEND_OPTIMIZER_PORTAL_MODAL_SHOWN]: SpendOptimizerPortalProperties;
  [EventName.SPEND_OPTIMIZER_PORTAL_CONTINUE_MERCHANT]: SpendOptimizerPortalProperties;
  [EventName.SPEND_OPTIMIZER_PORTAL_OPEN_BANK]: SpendOptimizerPortalProperties;
  [EventName.SPEND_OPTIMIZER_VOUCHER_INSTRUCTIONS_VIEWED]: BaseProperties;
  [EventName.SPEND_OPTIMIZER_ADD_CARD_CLICKED]: BaseProperties;
  [EventName.SPEND_OPTIMIZER_EDIT_INPUT_CLICKED]: BaseProperties;
  [EventName.SPEND_OPTIMIZER_TAB_CHANGED]: SpendOptimizerTabProperties;

  // Home
  [EventName.HOME_VIEWED]: HomeViewedProperties;
  [EventName.HOME_ERROR_RETRY_CLICKED]: BaseProperties;
  [EventName.INSTALL_APP_CTA_SHOWN]: InstallAppProperties;
  [EventName.INSTALL_APP_CTA_CLICKED]: InstallAppProperties;
  [EventName.INSTALL_APP_CTA_DISMISSED]: InstallAppProperties;
  [EventName.INSTALL_APP_PROMPT_RESULT]: InstallAppProperties;
  [EventName.INSTALL_APP_INSTALLED]: InstallAppProperties;
  [EventName.HOME_WELCOME_SMART_SPENDING_CLICKED]: BaseProperties;
  [EventName.HOME_WELCOME_GET_PERSONALIZED_CARD_CLICKED]: BaseProperties;
  [EventName.HOME_WELCOME_CHECK_BEST_CARD_CLICKED]: BaseProperties;
  [EventName.HOME_RECOMMENDATION_CARD_APPLY_CLICKED]: HomeRecommendationCardProperties;
  [EventName.HOME_QUICK_SPEND_SUBMITTED]: HomeQuickSpendProperties;
  [EventName.HOME_ADD_CARDS_CLICKED]: BaseProperties;
  [EventName.HOME_REWARDS_CLICKED]: HomeRewardsProperties;
  [EventName.HOME_POINTS_CLICKED]: HomePointsProperties;
  [EventName.ADD_CARD_MODAL_OPENED]: AddCardModalProperties;
  [EventName.ADD_CARD_ADDED]: AddCardChangeProperties;
  [EventName.ADD_CARD_REMOVED]: AddCardChangeProperties;

  // Chat
  [EventName.CHAT_SESSION_VIEWED]: ChatSessionViewedProperties;
  [EventName.CHAT_MESSAGE_SENT]: ChatMessageSentProperties;
  [EventName.CHAT_JOURNEY_ANSWER_SUBMITTED]: ChatJourneyAnswerProperties;
  [EventName.CHAT_CATEGORY_SELECTED]: ChatCategorySelectedProperties;
  [EventName.CHAT_RECOMMENDATION_REQUESTED]: ChatRecommendationProperties;
  [EventName.CHAT_RECOMMENDATION_RECEIVED]: ChatRecommendationProperties;
  [EventName.CHAT_CONTINUE_JOURNEY_CLICKED]: BaseProperties;
  [EventName.CHAT_SWITCH_CATEGORY_CLICKED]: ChatCategorySelectedProperties;
  [EventName.CHAT_END_JOURNEY]: BaseProperties;
  [EventName.CHAT_CARD_WHY_THIS_CLICKED]: ChatCardActionProperties;
  [EventName.CHAT_CARD_APPLY_CLICKED]: ChatCardActionProperties;
  [EventName.CHAT_FOLLOWUP_APPLY_CLICKED]: ChatCardActionProperties;
  [EventName.CHAT_CARD_DETAIL_APPLY_CLICKED]: ChatCardActionProperties;
  [EventName.CHAT_SIDEBAR_NEW_CHAT_CLICKED]: BaseProperties;
  [EventName.CHAT_SIDEBAR_SESSION_CLICKED]: ChatSidebarSessionProperties;
  [EventName.CHAT_SIDEBAR_HOME_CLICKED]: BaseProperties;

  // Redemption
  [EventName.REDEMPTION_VIEWED]: BaseProperties;
  [EventName.REDEMPTION_CARD_SELECTED]: RedemptionCardSelectedProperties;
  [EventName.REDEMPTION_POINTS_SUBMITTED]: RedemptionPointsSubmittedProperties;
  [EventName.REDEMPTION_RESULT_VIEWED]: RedemptionResultViewedProperties;
  [EventName.REDEMPTION_HOW_TO_REDEEM_CLICKED]: BaseProperties;
  [EventName.REDEMPTION_REDEEM_NOW_CLICKED]: RedemptionRedeemClickedProperties;
  [EventName.REDEMPTION_ADD_CARD_CLICKED]: BaseProperties;

  // Card Info
  [EventName.CARD_INFO_VIEWED]: BaseProperties;
  [EventName.CARD_INFO_CARD_SELECTED]: CardInfoCardSelectedProperties;
  [EventName.CARD_INFO_SEARCH_SUBMITTED]: CardInfoSearchProperties;
  [EventName.CARD_INFO_RESULT_VIEWED]: CardInfoSearchProperties;
  [EventName.CARD_INFO_ADVISOR_POPUP_SHOWN]: BaseProperties;
  [EventName.CARD_INFO_ADVISOR_FIND_OUT_CLICKED]: BaseProperties;
  [EventName.CARD_INFO_ADVISOR_DISMISSED]: BaseProperties;

  // Sale Landing
  [EventName.SALE_VIEWED]: SaleViewedProperties;
  [EventName.SALE_CTA_CLICKED]: SaleCtaClickedProperties;
  [EventName.SALE_CARD_SELECTED]: SaleCardSelectedProperties;
  [EventName.SALE_BREAKDOWN_RESULT_VIEWED]: SaleBreakdownResultViewedProperties;
  [EventName.SALE_SHOP_CLICKED]: SaleShopClickedProperties;
  [EventName.SALE_SAMPLE_OFFER_CLICKED]: SaleSampleOfferClickedProperties;

  // Campaign landing
  [EventName.CAMPAIGN_VIEWED]: CampaignViewedProperties;
  [EventName.CAMPAIGN_APPLY_CLICKED]: CampaignCardProperties;
  [EventName.CAMPAIGN_CARD_SELECTED]: CampaignCardProperties;
  [EventName.CAMPAIGN_FAQ_OPENED]: CampaignFaqOpenedProperties;
  [EventName.CAMPAIGN_WHATSAPP_CLICKED]: CampaignWhatsappClickedProperties;
  [EventName.CAMPAIGN_PICK_CARD_CLICKED]: CampaignWhatsappClickedProperties;
  [EventName.CAMPAIGN_SIGNIN_STARTED]: CampaignCardProperties;
  [EventName.CAMPAIGN_SIGNIN_COMPLETED]: CampaignCardProperties;

  [EventName.CASHBACK_PAGE_VIEWED]: CashbackPageViewedProperties;
  [EventName.CASHBACK_VOUCHER_REVEALED]: CashbackVoucherProperties;
  [EventName.CASHBACK_VOUCHER_COPIED]: CashbackVoucherProperties;
  [EventName.CASHBACK_VOUCHER_MARKED_USED]: CashbackVoucherProperties & { used: boolean };

  [EventName.DEALS_VIEWED]: DealsViewedProperties;
  [EventName.DEAL_CODE_COPIED]: DealActionProperties;
  [EventName.DEAL_CLICKED]: DealActionProperties;
  [EventName.DEALS_STORE_OPENED]: DealsStoreOpenedProperties;

  // Sign Up
  [EventName.SIGNUP_PAGE_VIEWED]: BaseProperties;
  [EventName.SIGNUP_USERNAME_CHECK_RESULT]: SignupUsernameCheckProperties;
  [EventName.SIGNUP_SUBMITTED]: SignupSubmittedProperties;
  [EventName.SIGNUP_SUCCEEDED]: BaseProperties;
  [EventName.SIGNUP_FAILED]: AuthFailureProperties;

  // Email Verify
  [EventName.EMAIL_VERIFY_PAGE_VIEWED]: EmailVerifyProperties;
  [EventName.EMAIL_VERIFY_SUBMITTED]: BaseProperties;
  [EventName.EMAIL_VERIFY_SUCCEEDED]: BaseProperties;
  [EventName.EMAIL_VERIFY_FAILED]: AuthFailureProperties;
  [EventName.EMAIL_VERIFY_RESEND_CLICKED]: BaseProperties;
  [EventName.EMAIL_VERIFY_RESEND_SUCCEEDED]: BaseProperties;
  [EventName.EMAIL_VERIFY_RESEND_FAILED]: ResendProperties;
  [EventName.EMAIL_VERIFY_CHANGE_EMAIL_CLICKED]: BaseProperties;

  // Sign In
  [EventName.SIGNIN_PAGE_VIEWED]: BaseProperties;
  [EventName.SIGNIN_SUBMITTED]: AuthBaseProperties;
  [EventName.SIGNIN_SUCCEEDED]: AuthBaseProperties;
  [EventName.SIGNIN_FAILED]: AuthFailureProperties;
  [EventName.SIGNIN_GOOGLE_CLICKED]: BaseProperties;
  [EventName.SIGNIN_MODAL_CLOSED]: BaseProperties;
  [EventName.SIGNIN_SKIP_CLICKED]: BaseProperties;

  // Forget / Change Password
  [EventName.FORGET_PASSWORD_CLICKED]: BaseProperties;
  [EventName.FORGET_PASSWORD_EMAIL_SENT]: BaseProperties;
  [EventName.FORGET_PASSWORD_EMAIL_FAILED]: ForgetPasswordProperties;
  [EventName.CHANGE_PASSWORD_PAGE_VIEWED]: BaseProperties;
  [EventName.CHANGE_PASSWORD_SUBMITTED]: BaseProperties;
  [EventName.CHANGE_PASSWORD_SUCCEEDED]: BaseProperties;
  [EventName.CHANGE_PASSWORD_FAILED]: AuthFailureProperties;

  // WhatsApp Mobile OTP
  [EventName.WHATSAPP_OTP_SEND_CLICKED]: WhatsappOtpBaseProperties;
  [EventName.WHATSAPP_OTP_SEND_SUCCEEDED]: WhatsappOtpSendSuccessProperties;
  [EventName.WHATSAPP_OTP_SEND_FAILED]: WhatsappOtpFailureProperties;
  [EventName.WHATSAPP_OTP_VERIFY_CLICKED]: WhatsappOtpBaseProperties;
  [EventName.WHATSAPP_OTP_VERIFY_SUCCEEDED]: WhatsappOtpBaseProperties;
  [EventName.WHATSAPP_OTP_VERIFY_FAILED]: WhatsappOtpFailureProperties;
  [EventName.WHATSAPP_OTP_RESEND_CLICKED]: WhatsappOtpBaseProperties;
  [EventName.WHATSAPP_OTP_EDIT_PHONE_CLICKED]: BaseProperties;

  // Advisor profile
  [EventName.ADVISOR_PROFILE_PROMPT_SHOWN]: BaseProperties;
  [EventName.ADVISOR_PROFILE_SUBMITTED]: AdvisorProfileSubmittedProperties;
  [EventName.ADVISOR_PROFILE_SUCCEEDED]: AdvisorProfileBaseProperties;
  [EventName.ADVISOR_PROFILE_FAILED]: AdvisorProfileFailedProperties;

  // Profile completion
  [EventName.PROFILE_COMPLETION_VIEWED]: ProfileCompletionProperties;
  [EventName.PROFILE_COMPLETION_SAVED]: ProfileCompletionSavedProperties;
}
