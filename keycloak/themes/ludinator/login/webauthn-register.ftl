<#-- Ajouter une passkey, rewritten from the Keycloak 26.4 base webauthn-register.ftl. Shown for the app-initiated
     action (kc_action=webauthn-register-passwordless, button in « Moi »): « Plus tard » posts cancel-aia, which
     Keycloak honours only for an app-initiated action. The WebAuthn form, inputs and script are kept from the original. -->
<#import "template.ftl" as layout>
<@layout.registrationLayout; section>
    <#if section = "header">
        ${msg("passkeyRegisterTitle")}
    <#elseif section = "form">
        <p id="kc-passkey-prompt">${msg("passkeyRegisterPrompt")}</p>

        <form id="register" action="${url.loginAction}" method="post">
            <input type="hidden" id="clientDataJSON" name="clientDataJSON"/>
            <input type="hidden" id="attestationObject" name="attestationObject"/>
            <input type="hidden" id="publicKeyCredentialId" name="publicKeyCredentialId"/>
            <input type="hidden" id="authenticatorLabel" name="authenticatorLabel"/>
            <input type="hidden" id="transports" name="transports"/>
            <input type="hidden" id="error" name="error"/>
        </form>

        <script type="module">
            import { registerByWebAuthn } from "${url.resourcesPath}/js/webauthnRegister.js";
            const registerButton = document.getElementById('registerWebAuthn');
            registerButton.addEventListener("click", function() {
                const input = {
                    challenge : '${challenge}',
                    userid : '${userid}',
                    username : '${username}',
                    signatureAlgorithms : [<#list signatureAlgorithms as sigAlg>${sigAlg?c},</#list>],
                    rpEntityName : '${rpEntityName}',
                    rpId : '${rpId}',
                    attestationConveyancePreference : '${attestationConveyancePreference}',
                    authenticatorAttachment : '${authenticatorAttachment}',
                    requireResidentKey : '${requireResidentKey}',
                    userVerificationRequirement : '${userVerificationRequirement}',
                    createTimeout : ${createTimeout?c},
                    excludeCredentialIds : '${excludeCredentialIds}',
                    initLabel : "${msg("webauthn-registration-init-label")?no_esc}",
                    initLabelPrompt : "${msg("webauthn-registration-init-label-prompt")?no_esc}",
                    errmsg : "${msg("webauthn-unsupported-browser-text")?no_esc}"
                };
                registerByWebAuthn(input);
            }, { once: true });
        </script>

        <div class="ds-stack ds-stack--tight">
            <button type="button" class="ds-button ds-button--primary ds-button--block" id="registerWebAuthn">${msg("doAddPasskey")}</button>
            <#if !isSetRetry?has_content && isAppInitiatedAction?has_content>
                <form action="${url.loginAction}" id="kc-webauthn-settings-form" method="post">
                    <button type="submit" class="ds-button ds-button--secondary ds-button--block" id="cancelWebAuthnAIA" name="cancel-aia" value="true">${msg("doLater")}</button>
                </form>
            </#if>
        </div>
    </#if>
</@layout.registrationLayout>
