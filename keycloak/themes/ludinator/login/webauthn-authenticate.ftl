<#-- Passkey, rewritten from the Keycloak 26.4 base webauthn-authenticate.ftl. The WebAuthn forms, inputs and script
     are kept from the original. -->
<#import "template.ftl" as layout>
<@layout.registrationLayout displayInfo=(realm.registrationAllowed && !registrationDisabled??); section>
    <#if section = "header">
        ${kcSanitize(msg("webauthn-login-title"))?no_esc}
    <#elseif section = "form">
        <div id="kc-form-webauthn" class="ds-stack">
            <form id="webauth" action="${url.loginAction}" method="post">
                <input type="hidden" id="clientDataJSON" name="clientDataJSON"/>
                <input type="hidden" id="authenticatorData" name="authenticatorData"/>
                <input type="hidden" id="signature" name="signature"/>
                <input type="hidden" id="credentialId" name="credentialId"/>
                <input type="hidden" id="userHandle" name="userHandle"/>
                <input type="hidden" id="error" name="error"/>
            </form>

            <#if authenticators??>
                <form id="authn_select">
                    <#list authenticators.authenticators as authenticator>
                        <input type="hidden" name="authn_use_chk" value="${authenticator.credentialId}"/>
                    </#list>
                </form>

                <#if shouldDisplayAuthenticators?? && shouldDisplayAuthenticators>
                    <#if authenticators.authenticators?size gt 1>
                        <p>${kcSanitize(msg("webauthn-available-authenticators"))?no_esc}</p>
                    </#if>
                    <ul class="kc-login__authenticators ds-stack">
                        <#list authenticators.authenticators as authenticator>
                            <li id="kc-webauthn-authenticator-item-${authenticator?index}" class="ds-stack ds-stack--tight">
                                <p id="kc-webauthn-authenticator-label-${authenticator?index}" class="ds-field__label">${kcSanitize(msg('${authenticator.label}'))?no_esc}</p>
                                <#if authenticator.transports?? && authenticator.transports.displayNameProperties?has_content>
                                    <p id="kc-webauthn-authenticator-transport-${authenticator?index}" class="ds-field__hint"><#list authenticator.transports.displayNameProperties as nameProperty>${kcSanitize(msg('${nameProperty!}'))?no_esc}<#sep>, </#list></p>
                                </#if>
                                <p class="ds-field__hint">
                                    <span id="kc-webauthn-authenticator-createdlabel-${authenticator?index}">${kcSanitize(msg('webauthn-createdAt-label'))?no_esc}</span>
                                    <span id="kc-webauthn-authenticator-created-${authenticator?index}">${kcSanitize(authenticator.createdAt)?no_esc}</span>
                                </p>
                            </li>
                        </#list>
                    </ul>
                </#if>
            </#if>

            <div id="kc-form-buttons" class="ds-stack ds-stack--tight">
                <button id="authenticateWebAuthnButton" type="button" autofocus class="ds-button ds-button--primary ds-button--block">${kcSanitize(msg("webauthn-doAuthenticate"))?no_esc}</button>
            </div>
        </div>

        <script type="module">
            import { authenticateByWebAuthn } from "${url.resourcesPath}/js/webauthnAuthenticate.js";
            const authButton = document.getElementById('authenticateWebAuthnButton');
            authButton.addEventListener("click", function() {
                const input = {
                    isUserIdentified : ${isUserIdentified},
                    challenge : '${challenge}',
                    userVerification : '${userVerification}',
                    rpId : '${rpId}',
                    createTimeout : ${createTimeout?c},
                    errmsg : "${msg("webauthn-unsupported-browser-text")?no_esc}"
                };
                authenticateByWebAuthn(input);
            }, { once: true });
        </script>
    <#elseif section = "info">
        <#if realm.registrationAllowed && !registrationDisabled??>
            <p id="kc-registration">${msg("noAccount")} <a href="${url.registrationUrl}">${msg("doRegister")}</a></p>
        </#if>
    </#if>
</@layout.registrationLayout>
