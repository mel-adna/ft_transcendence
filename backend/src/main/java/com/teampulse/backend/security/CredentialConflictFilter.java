package com.teampulse.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;

import com.teampulse.backend.service.AuthCookieService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.List;
import java.util.Map;


@RequiredArgsConstructor
public class CredentialConflictFilter extends OncePerRequestFilter {
	private final ObjectMapper objectMapper;

	@Override
	protected void doFilterInternal(
			@NonNull HttpServletRequest request,
			@NonNull HttpServletResponse response,
			@NonNull FilterChain filterChain)
			throws ServletException, IOException {

		String authorization =
				request.getHeader(HttpHeaders.AUTHORIZATION);

		List<String> apiKeys =
				Collections.list(request.getHeaders("X-API-Key"));

		boolean isPublicApi =
				request.getServletPath().startsWith("/public/");

		boolean duplicateApiKeys = apiKeys.size() > 1
				|| apiKeys.stream().anyMatch(key -> key.contains(","));

		boolean duplicateCookies = !isPublicApi && (
				hasDuplicateCookie(request, AuthCookieService.ACCESS_TOKEN)
						|| hasDuplicateCookie(request, AuthCookieService.REFRESH_TOKEN)
		);

		if (authorization != null
				|| (!isPublicApi && !apiKeys.isEmpty())
				|| duplicateApiKeys
				|| duplicateCookies) {

			response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
			response.setContentType(MediaType.APPLICATION_JSON_VALUE);
			response.setCharacterEncoding(StandardCharsets.UTF_8.name());

			Map<String, Object> body = Map.of(
					"status", 400,
					"error", "Bad Request",
					"message", "Unsupported or ambiguous authentication credentials.",
					"path", request.getRequestURI()
			);

			objectMapper.writeValue(response.getWriter(), body);
			return;
		}

		filterChain.doFilter(request, response);
	}

	private boolean hasDuplicateCookie(
			HttpServletRequest request, String cookieName) {

		Cookie[] cookies = request.getCookies();

		if (cookies == null) {
			return false;
		}

		int count = 0;

		for (Cookie cookie : cookies) {
			if (cookieName.equals(cookie.getName())) {
				count++;

				if (count > 1) {
					return true;
				}
			}
		}

		return false;
	}
}
