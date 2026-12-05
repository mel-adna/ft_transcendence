package com.teampulse.backend.security;

import java.util.Date;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

import javax.crypto.SecretKey;

import io.jsonwebtoken.MalformedJwtException;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;

@Component
public class JwtUtils {

	@Value("${app.jwt.secret}")
	private String secretKey;

	@Value("${app.jwt.access-expiration-ms}")
	private long jwtExpiration;

	private SecretKey cachedSignInKey;

	@PostConstruct
	public void validateAndInitKey() {
		if (secretKey == null || secretKey.isBlank()) {
			throw new IllegalStateException("CRITICAL: JWT secret key is not configured.");
		}
		byte[] keyBytes = Decoders.BASE64.decode(secretKey);
		if (keyBytes.length < 32) {
			throw new IllegalStateException("CRITICAL: JWT secret key must be at least 256 bits (32 bytes) long for HMAC-SHA256 strength.");
		}
		if (jwtExpiration <= 0) {
			throw new IllegalStateException("CRITICAL: JWT expiration time must be greater than 0.");
		}
		this.cachedSignInKey = Keys.hmacShaKeyFor(keyBytes);
	}

	public String extractUsername(String token) {
		return extractClaim(token, claims -> claims.getSubject());
	}

	public <T> T extractClaim(String token, Function<Claims, T> claimsResolver) {
		final Claims claims = extractAllClaims(token);
		return claimsResolver.apply(claims);
	}

	public String generateToken(UserDetails userDetails) {
		Map<String, Object> extraClaims = new HashMap<>();

		if (userDetails instanceof UserPrincipal principal && principal.getUser() != null) {
			var user = principal.getUser();

			extraClaims.put("id", user.getId().toString());
			extraClaims.put("sv", user.getSecurityVersion());

			String firstName = user.getFirstName() != null ? user.getFirstName() : "";
			String lastName = user.getLastName() != null ? user.getLastName() : "";
			String fullName = (firstName + " " + lastName).trim();

			extraClaims.put("name", fullName.isEmpty() ? user.getEmail() : fullName);
		}

		return generateToken(extraClaims, userDetails);
	}

	public String generateToken(Map<String, Object> extraClaims, UserDetails userDetails) {
		return Jwts.builder()
				.claims(extraClaims)
				.subject(userDetails.getUsername())
				.issuedAt(new Date(System.currentTimeMillis()))
				.expiration(new Date(System.currentTimeMillis() + jwtExpiration))
				.signWith(getSignInKey())
				.compact();
	}

	public boolean isTokenValid(String token, UserDetails userDetails) {
		final String username = extractUsername(token);
		return (username.equals(userDetails.getUsername())) && !isTokenExpired(token);
	}

	private boolean isTokenExpired(String token) {
		return extractExpiration(token).before(new Date());
	}

	private Date extractExpiration(String token) {
		return extractClaim(token, Claims::getExpiration);
	}

	public UUID extractUserId(String token) {
		String userId = extractClaim(token,
				claims -> claims.get("id", String.class));

		if (userId == null || userId.isBlank()) {
			throw new MalformedJwtException(
					"Missing user ID claim");
		}

		return UUID.fromString(userId);
	}

	private Claims extractAllClaims(String token) {
		Claims claims = Jwts.parser()
				.verifyWith(getSignInKey())
				.build()
				.parseSignedClaims(token)
				.getPayload();
		if (claims.getSubject() == null || claims.getSubject().isBlank()
				|| claims.getExpiration() == null || claims.getIssuedAt() == null) {
			throw new MalformedJwtException("Missing required access token claims");
		}
		return claims;
	}

	private SecretKey getSignInKey() {
		return this.cachedSignInKey != null ? this.cachedSignInKey : Keys.hmacShaKeyFor(Decoders.BASE64.decode(secretKey));
	}

	public Long extractSecurityVersion(String token) {
		return extractClaim(token, claims -> claims.get("sv", Long.class));
	}
}
