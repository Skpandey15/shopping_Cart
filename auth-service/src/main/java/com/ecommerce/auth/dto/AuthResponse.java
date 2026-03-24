package com.ecommerce.auth.dto;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class AuthResponse {
    private String accessToken;
    private String refreshToken;
    private String tokenType;       // "Bearer"
    private long   expiresIn;       // access token TTL in seconds
    private String userId;
    private String email;
    private String role;
}
