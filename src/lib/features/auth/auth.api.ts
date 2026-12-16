import { apiClient, ENDPOINTS } from '$core/api';
import { APP_CONFIG } from '$core/constants';
import { authStore, type AuthUser } from '$core/stores';
import type { LoginRequest, LoginResponseData, UserPrincipalData } from './auth.types';

export async function login(input: LoginRequest): Promise<LoginResponseData> {
  const resData = await apiClient.postData<LoginResponseData>(
    ENDPOINTS.IDENTITY.LOGIN,
    input
  );

  if (resData && resData.accessToken && resData.user) {
    const user = resData.user;
    const sessionUser: AuthUser = {
      id: user.userId,
      username: user.username,
      fullName: user.username,
      email: `${user.username}@${APP_CONFIG.EMAIL_DOMAIN}`,
      roles: user.roles || [],
      permissions: user.permissions || [],
      companyId: user.companyId
    };

    authStore.setSession(resData.accessToken, sessionUser, resData.refreshToken);
  }

  return resData;
}

export async function getCurrentUser(): Promise<UserPrincipalData> {
  return await apiClient.getData<UserPrincipalData>(ENDPOINTS.IDENTITY.ME);
}

export async function refreshSessionToken(): Promise<boolean> {
  return await authStore.refreshSession();
}

export async function logout(): Promise<void> {
  try {
    await apiClient.post(ENDPOINTS.IDENTITY.LOGOUT);
  } catch {
    // Best-effort server logout
  } finally {
    authStore.logout();
  }
}
