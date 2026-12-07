package com.fraudguard.auth.entity;

import com.fraudguard.auth.dto.response.Role;
import jakarta.persistence.*;
import java.util.UUID;
import java.time.Instant;

@Entity
@Table(name = "auth_accounts")
public class Account {
    @Id
    private UUID id;
    @Column(name = "login_name", nullable = false, unique = true, length = 128)
    private String loginName;
    @Column(name = "display_name", length = 120)
    private String displayName;
    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private Role role;
    @Column(name = "workspace_id")
    private UUID workspaceId;
    @Column(name = "workspace_key", length = 64)
    private String workspaceKey;
    @Column(nullable = false)
    private boolean enabled;
    @Column(name = "must_change_password", nullable = false)
    private boolean mustChangePassword;
    @Version private Long version;
    private long accessRevision;
    private long credentialRevision;
    private Instant deletedAt;
    public long getAccessRevision() { return accessRevision; }
    public long getCredentialRevision() { return credentialRevision; }
    public Instant getDeletedAt() { return deletedAt; }
    public void unlockAccess() {
        if (deletedAt != null) throw new IllegalStateException("Deleted accounts cannot be unlocked");
        enabled = true; accessRevision++;
        if (setupPending) { setupTokenHash=null; setupExpiresAt=null; deliveryStatus="PENDING"; }
    }
    public void softDelete(Instant now) { lockAccess(); deletedAt=now; }

    @Column(length=254) private String contactEmail;
    private boolean setupPending;
    @Column(length=64) private String setupTokenHash;
    private Instant setupExpiresAt;
    @Column(length=20) private String deliveryStatus="NOT_REQUIRED";

    protected Account() { }

    public Account(String loginName, String passwordHash, Role role, UUID workspaceId, String workspaceKey) {
        if (role.isPlatformRole() ? workspaceId != null || workspaceKey != null
                : workspaceId == null || workspaceKey == null || workspaceKey.isBlank()) {
            throw new IllegalArgumentException("Account role and workspace scope do not match");
        }
        this.id = UUID.randomUUID();
        this.loginName = loginName;
        this.passwordHash = passwordHash;
        this.role = role;
        this.workspaceId = workspaceId;
        this.workspaceKey = workspaceKey;
        this.enabled = true;
        this.mustChangePassword = true;
    }

    public UUID getId() { return id; }
    public String getLoginName() { return loginName; }
    public String getDisplayName() { return displayName == null ? loginName : displayName; }
    public String getPasswordHash() { return passwordHash; }
    public Role getRole() { return role; }
    public UUID getWorkspaceId() { return workspaceId; }
    public String getWorkspaceKey() { return workspaceKey; }
    public boolean isEnabled() { return enabled; }
    public boolean isMustChangePassword() { return mustChangePassword; }

    public void changeDisplayName(String name) {
        if (name == null || name.isBlank() || name.length() > 120) {
            throw new IllegalArgumentException("Display name must contain 1 to 120 characters");
        }
        displayName = name.strip();
    }

    public void changePassword(String hash) {
        passwordHash = hash;
        credentialRevision++;
        mustChangePassword = false;
    }
    public void provision(String name,String email) { changeDisplayName(name);contactEmail=email;setupPending=true;queueSetup(); }
    public void queueSetup() { setupTokenHash=null;setupExpiresAt=null;deliveryStatus="PENDING";accessRevision++; }
    public void issueSetup(String hash,Instant expires) { setupTokenHash=hash;setupExpiresAt=expires;deliveryStatus="SENT"; }
    public void finishSetup(String hash) { changePassword(hash);setupPending=false;setupTokenHash=null;setupExpiresAt=null; }
    public void changePersonnelRole(Role next) { role=next;accessRevision++; }
    public void touchPermissions() { accessRevision++; }
    public void lockAccess() { enabled=false;setupTokenHash=null;setupExpiresAt=null;deliveryStatus="NOT_REQUIRED";accessRevision++; }
    public Long getVersion() { return version; }
    public String getContactEmail() { return contactEmail; }
    public boolean isSetupPending() { return setupPending; }
    public String getSetupTokenHash() { return setupTokenHash; }
    public Instant getSetupExpiresAt() { return setupExpiresAt; }
    public String getDeliveryStatus() { return deliveryStatus; }
}
