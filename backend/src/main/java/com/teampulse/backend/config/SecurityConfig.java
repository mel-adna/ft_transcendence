package com.teampulse.backend.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.teampulse.backend.security.ApiKeyAuthFilter;
import com.teampulse.backend.security.CredentialConflictFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.core.annotation.Order;
import org.springframework.boot.web.servlet.FilterRegistrationBean;

import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

import com.teampulse.backend.security.JwtAuthenticationFilter;

import lombok.RequiredArgsConstructor;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;

import java.time.LocalDateTime;
import java.util.Map;


@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfig {
		private final JwtAuthenticationFilter jwtAuthFilter;
		private final UserDetailsService customUserDetailsService;
		private final ApiKeyAuthFilter apiKeyAuthFilter;

		@Bean
		@Order(1)
		public SecurityFilterChain apiKeySecurityFilterChain(
				HttpSecurity http,
				ObjectMapper objectMapper) throws Exception {

			http
					.securityMatcher("/public/**")

					.csrf(AbstractHttpConfigurer::disable)
					.cors(Customizer.withDefaults())
					.formLogin(AbstractHttpConfigurer::disable)
					.httpBasic(AbstractHttpConfigurer::disable)
					.logout(AbstractHttpConfigurer::disable)

					.sessionManagement(session -> session
							.sessionCreationPolicy(SessionCreationPolicy.STATELESS))

					.requestCache(AbstractHttpConfigurer::disable)

					.exceptionHandling(ex -> ex
							.authenticationEntryPoint(unauthorizedHandler(objectMapper))
							.accessDeniedHandler(forbiddenHandler(objectMapper)))

					.authorizeHttpRequests(auth -> auth
							.anyRequest().hasAuthority("API_ACCESS"))

					.addFilterBefore(apiKeyAuthFilter, UsernamePasswordAuthenticationFilter.class)
					.addFilterBefore(new CredentialConflictFilter(objectMapper), ApiKeyAuthFilter.class);

			return http.build();
		}

		@Bean
		@Order(2)
		public SecurityFilterChain jwtSecurityFilterChain(HttpSecurity http,
		                                                  ObjectMapper objectMapper,
		                                                  AuthenticationProvider authenticationProvider) throws Exception {

			CookieCsrfTokenRepository csrfRepository = CookieCsrfTokenRepository.withHttpOnlyFalse();
			csrfRepository.setCookieCustomizer(cookie -> cookie
					.secure(true)
					.sameSite("strict")
					.path("/"));
			http
					.csrf(csrf -> csrf
							.csrfTokenRepository(csrfRepository)
							.csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))
					.cors(Customizer.withDefaults())
					.formLogin(AbstractHttpConfigurer::disable)
					.httpBasic(AbstractHttpConfigurer::disable)
					.logout(AbstractHttpConfigurer::disable)

					.headers(headers -> headers
							.frameOptions(frame -> frame.sameOrigin())
					)

					.sessionManagement(session -> session
							.sessionCreationPolicy(SessionCreationPolicy.STATELESS))

					.requestCache(AbstractHttpConfigurer::disable)

					.exceptionHandling(ex -> ex
							.authenticationEntryPoint(unauthorizedHandler(objectMapper))
							.accessDeniedHandler(forbiddenHandler(objectMapper)))

					.authorizeHttpRequests(auth -> auth
							.requestMatchers(
									"/auth/csrf",
									"/auth/signup",
									"/auth/login",
									"/auth/google",
									"/auth/forgot-password",
									"/auth/reset-password",
									"/auth/verify-email",
									"/auth/resend-verification",
									"/auth/refresh",
									"/auth/logout",

									"/actuator/health",
									"/actuator/prometheus",

									"/v3/api-docs/**",
									"/swagger-ui/**",
									"/swagger-ui.html",

									"/error"
							).permitAll()
							.anyRequest().authenticated()
					)

					.authenticationProvider(authenticationProvider)

					.addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)
					.addFilterBefore(new CredentialConflictFilter(objectMapper), JwtAuthenticationFilter.class);

			return http.build();
		}

	    @Bean
	    public AuthenticationProvider authenticationProvider(PasswordEncoder passwordEncoder) {
	        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(customUserDetailsService);

	        provider.setPasswordEncoder(passwordEncoder);
	        return provider;
	    }

	    @Bean
	    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
	        return config.getAuthenticationManager();
	    }

	    @Bean
	    public PasswordEncoder passwordEncoder() {
	        return new BCryptPasswordEncoder(12);
	    }

	    @Bean
	    public FilterRegistrationBean<JwtAuthenticationFilter> jwtFilterRegistration() {
	        FilterRegistrationBean<JwtAuthenticationFilter> registration = new FilterRegistrationBean<>(jwtAuthFilter);

	        registration.setEnabled(false);

	        return registration;
	    }

	    @Bean
	    public FilterRegistrationBean<ApiKeyAuthFilter> apiKeyFilterRegistration() {
	        FilterRegistrationBean<ApiKeyAuthFilter> registration = new FilterRegistrationBean<>(apiKeyAuthFilter);

	        registration.setEnabled(false);

	        return registration;
	    }

	    private AuthenticationEntryPoint unauthorizedHandler(ObjectMapper objectMapper) {

	        return (request, response, exception) ->
	                writeError(
	                        request,
	                        response,
	                        objectMapper,
	                        HttpServletResponse.SC_UNAUTHORIZED,
	                        "Unauthorized",
	                        "Full authentication is required or token has expired."
	                );
	    }

	    private AccessDeniedHandler forbiddenHandler(ObjectMapper objectMapper) {

	        return (request, response, exception) ->
	                writeError(
	                        request,
	                        response,
	                        objectMapper,
	                        HttpServletResponse.SC_FORBIDDEN,
	                        "Forbidden",
	                        "You do not have permission to access this resource."
	                );
	    }

	    private void writeError(HttpServletRequest request, HttpServletResponse response,
	                            ObjectMapper objectMapper, int status, String error, String message) throws IOException {

	        response.setStatus(status);
	        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
	        response.setCharacterEncoding(StandardCharsets.UTF_8.name());

	        Map<String, Object> body = Map.of(
	                "timestamp", LocalDateTime.now().toString(),
	                "status", status,
	                "error", error,
	                "message", message,
	                "path", request.getRequestURI()
	        );

	        objectMapper.writeValue(response.getWriter(), body);
	    }
}
