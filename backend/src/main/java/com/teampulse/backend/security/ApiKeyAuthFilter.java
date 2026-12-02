package com.teampulse.backend.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.teampulse.backend.model.User;
import com.teampulse.backend.service.ApiKeyService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;


@Component
@RequiredArgsConstructor
public class ApiKeyAuthFilter extends OncePerRequestFilter {

	private final ApiKeyService apiKeyService;
	private final ObjectMapper objectMapper;

	@Override
	protected void doFilterInternal(@NonNull HttpServletRequest request,
	                                @NonNull HttpServletResponse response,
	                                @NonNull FilterChain filterChain) throws ServletException, IOException {

		String apiKeyHeader = request.getHeader("X-API-Key");
		if (apiKeyHeader == null || apiKeyHeader.isBlank()) {
			sendUnauthorizedError(response, "Missing X-API-KEY header");
			return;
		}

		User user = apiKeyService.validateApiKeyAndGetUser(apiKeyHeader);

		if (user == null) {
			sendUnauthorizedError(response, "Invalid or revoked X-API-KEY header");
			return;
		}

		UserPrincipal userPrincipal = new UserPrincipal(user);

		if (!userPrincipal.isAccountNonLocked() || !userPrincipal.isEnabled()
				|| !userPrincipal.isAccountNonExpired()
				|| !userPrincipal.isCredentialsNonExpired()) {

			sendUnauthorizedError(response, "User account is not available");
			return;
		}

		UsernamePasswordAuthenticationToken authToken = new UsernamePasswordAuthenticationToken(
				userPrincipal,
				null,
				List.of(new SimpleGrantedAuthority("API_ACCESS"))
		);

		authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));

		SecurityContext context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(authToken);
		SecurityContextHolder.setContext(context);

		filterChain.doFilter(request, response);
	}

	private void sendUnauthorizedError(HttpServletResponse response, String message) throws IOException {

		response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
		response.setContentType(MediaType.APPLICATION_JSON_VALUE);
		response.setCharacterEncoding(StandardCharsets.UTF_8.name());

		Map<String, String> errorResponse = Map.of(
				"error", "Unauthorized",
				"message", message
		);

		objectMapper.writeValue(response.getWriter(), errorResponse);
	}
}
