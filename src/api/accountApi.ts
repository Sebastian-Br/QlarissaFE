import type { RegisterUserRequest } from "../models/RegisterUserRequest";
import type { UserLoginRequest } from "../models/UserLoginRequest";
import { clearAccessToken } from "./authenticatedFetch";
const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

// Replace these paths with the backend availability endpoints when they are available.
export const USERNAME_AVAILABILITY_ENDPOINT = "/api/Account/CheckUsernameAvailability";
export const EMAIL_AVAILABILITY_ENDPOINT = "/api/Account/CheckEmailAvailability";

export interface AvailabilityResponse {
  available: boolean;
}

export async function checkUsernameAvailability(username: string, signal?: AbortSignal): Promise<AvailabilityResponse> {
  const response = await fetch(`${BASE_URL}${USERNAME_AVAILABILITY_ENDPOINT}?username=${encodeURIComponent(username)}`, {
    signal,
    headers: { accept: "*/*" },
  });

  if (!response.ok) throw new Error("Unable to check username availability.");
  return response.json();
}

export async function checkEmailAvailability(email: string, signal?: AbortSignal): Promise<AvailabilityResponse> {
  const response = await fetch(`${BASE_URL}${EMAIL_AVAILABILITY_ENDPOINT}?email=${encodeURIComponent(email)}`, {
    signal,
    headers: { accept: "*/*" },
  });

  if (!response.ok) throw new Error("Unable to check email availability.");
  return response.json();
}


export async function registerUser(data: RegisterUserRequest): Promise<Response> {
  return fetch(`${BASE_URL}/api/Account/Register`, {
  method: "POST",
  credentials: "include",
  headers: {
    "Content-Type": "application/json",
    "accept": "*/*"
  },
  body: JSON.stringify(data)});
}

export async function loginAsUser(data: UserLoginRequest): Promise<Response> {
  return fetch(`${BASE_URL}/api/Account/Login`, {
  method: "POST",
  credentials: "include",
  headers: {
    "Content-Type": "application/json",
    "accept": "*/*"
  },
  body: JSON.stringify(data)});
}

export async function logoutUser(): Promise<void> {
  try {
    await fetch(`${BASE_URL}/api/Account/Logout`, {
      method: "POST",
      credentials: "include",
    });
  } finally {
    clearAccessToken(true);
  }
}
