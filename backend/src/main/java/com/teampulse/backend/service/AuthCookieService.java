package com.teampulse.backend.service;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;

import java.time.Duration;


@Service
public class AuthCookieService {

	public static final String ACCESS_TOKEN = "accessToken";
	public static final String REFRESH_TOKEN = "refreshToken";

	private static final String ACCESS_PATH = "/";
	private static final String REFRESH_PATH = "/api/v1/auth";

	@Value("${app.jwt.access-expiration-ms}")
	private long accessExpirationMs;

	@Value("${app.jwt.refresh-expiration-ms}")
	private long refreshExpirationMs;


	public void setAuthCookies(HttpServletResponse response, String accessToken, String refreshToken) {
		addCookie(response, ACCESS_TOKEN, accessToken, ACCESS_PATH, accessExpirationMs);
		addCookie(response, REFRESH_TOKEN, refreshToken, REFRESH_PATH, refreshExpirationMs);
	}

	public void clearAuthCookies(HttpServletResponse response) {
		addCookie(response, ACCESS_TOKEN, "", ACCESS_PATH, 0);
		addCookie(response, REFRESH_TOKEN, "", REFRESH_PATH, 0);
	}

	private void addCookie(HttpServletResponse response, String name,
	                       String value, String path, long maxAgeMs) {

		ResponseCookie cookie = ResponseCookie
				.from(name, value)
				.httpOnly(true)
				.secure(true)
				.sameSite("Strict")
				.path(path)
				.maxAge(Duration.ofMillis(maxAgeMs))
				.build();

		response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
	}
}