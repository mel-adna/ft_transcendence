package com.teampulse.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;


@RequiredArgsConstructor
public class CredentialConflictFilter extends OncePerRequestFilter {
	private final ObjectMapper objectMapper;

	@Override
	protected void doFilterInternal(@NonNull HttpServletRequest request,
	                                @NonNull HttpServletResponse response,
	                                @NonNull FilterChain filterChain) throws ServletException, IOException {

		String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
		String apiKey = request.getHeader("X-API-Key");

		boolean isPublicApi = request.getServletPath().startsWith("/public/");

		if (authorization != null || (!isPublicApi && apiKey != null)) {
			response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
			response.setContentType(MediaType.APPLICATION_JSON_VALUE);
			response.setCharacterEncoding(StandardCharsets.UTF_8.name());

			Map<String, Object> body = Map.of(
					"status", 400,
					"error", "Bad Request",
					"message", "Unsupported authentication credentials.",
					"path", request.getRequestURI()
			);

			objectMapper.writeValue(response.getWriter(), body);

			return;
		}

		filterChain.doFilter(request, response);
	}
}
