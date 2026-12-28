<#-- Compte déjà existant (a Google address matching an e-mail account), rewritten from the Keycloak 26.4 base template.
     Keycloak's default flow is kept: confirm once with the password of that account, then the two are linked. -->
<#import "template.ftl" as layout>
<@layout.registrationLayout; section>
    <#if section = "header">
        ${msg("confirmLinkIdpTitle")}
    <#elseif section = "form">
        <form id="kc-register-form" action="${url.loginAction}" method="post">
            <div class="ds-stack ds-stack--tight">
                <button type="submit" class="ds-button ds-button--primary ds-button--block" name="submitAction" id="linkAccount" value="linkAccount">${msg("confirmLinkIdpContinue", idpDisplayName)}</button>
                <#if !hideReviewButton?has_content>
                    <button type="submit" class="ds-button ds-button--secondary ds-button--block" name="submitAction" id="updateProfile" value="updateProfile">${msg("confirmLinkIdpReviewProfile")}</button>
                </#if>
            </div>
        </form>
    </#if>
</@layout.registrationLayout>
