package com.fraudguard.ingestion.entity;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name="merchant_connections")
public class MerchantConnection {
    @Id private UUID id;
    private UUID workspaceId;
    @Column(length=120) private String label;
    @Column(length=500) private String sourceUrl;
    @Column(columnDefinition="text") private String protectedSecret;
    private boolean enabled;
    private long revision;
    private UUID createdBy;
    private Instant createdAt, updatedAt, lastPingAt, verifiedAt, lastReceivedAt;
    @Column(length=40) private String lastOutcome;
    protected MerchantConnection() {}
    public MerchantConnection(UUID id, UUID workspace, UUID actor, String label, String source, String secret, Instant now) {
        this.id=id; workspaceId=workspace; createdBy=actor; this.label=label;
        sourceUrl=source; protectedSecret=secret; enabled=true; createdAt=now; updatedAt=now;
    }
    public void changeEnabled(boolean value, Instant now) { enabled=value; revision++; updatedAt=now; }
    public void rotate(String secret, Instant now) {
        protectedSecret=secret; verifiedAt=null; lastPingAt=null; revision++; updatedAt=now;
    }
    public void ping(Instant now) { lastPingAt=now; }
    public void received(Instant now, String outcome) { verifiedAt=now; lastReceivedAt=now; lastOutcome=outcome; }
    public UUID getId(){return id;}
    public UUID getWorkspaceId(){return workspaceId;}
    public String getLabel(){return label;}
    public String getSourceUrl(){return sourceUrl;}
    public String getProtectedSecret(){return protectedSecret;}
    public boolean isEnabled(){return enabled;}
    public long getRevision(){return revision;}
    public UUID getCreatedBy(){return createdBy;}
    public Instant getCreatedAt(){return createdAt;}
    public Instant getUpdatedAt(){return updatedAt;}
    public Instant getLastPingAt(){return lastPingAt;}
    public Instant getVerifiedAt(){return verifiedAt;}
    public Instant getLastReceivedAt(){return lastReceivedAt;}
    public String getLastOutcome(){return lastOutcome;}
}
