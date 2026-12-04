package com.teampulse.backend.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Getter
@AllArgsConstructor
@Builder
public class AuthResponse {

	@JsonIgnore
	private String accessToken;

	@JsonIgnore
	private String refreshToken;

	private UserResponse user;
	private Long accessTokenExpiresAt;
}