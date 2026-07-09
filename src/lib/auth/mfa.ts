// MFA configuration is managed server-side via the auth API.
// The frontend calls /api/v1/auth/mfa/enable and /api/v1/auth/mfa/disable
// to manage MFA state. The user's mfa_enabled field on the profile
// object reflects the current server-side state.
//
// No local MFA policy defaults or localStorage caching is used.
// All MFA policy and state is driven by the backend.

export {}
