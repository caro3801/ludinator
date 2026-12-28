<#-- Connexion, rewritten from the Keycloak 26.4 base login.ftl: Discord (primary) then Google (secondary), in guiOrder, then the e-mail form,
     then the passkey button (parent passkeys.ftl macro, kept as is with its conditional UI). -->
<#import "template.ftl" as layout>
<#import "passkeys.ftl" as passkeys>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('username','password') displayInfo=realm.password && realm.registrationAllowed && !registrationDisabled??; section>
    <#if section = "header">
        ${msg("loginAccountTitle")}
    <#elseif section = "form">
        <#if realm.password && social?? && social.providers?has_content>
            <ul id="kc-social-providers" class="kc-login__providers ds-stack ds-stack--tight">
                <#list social.providers as p>
                    <li>
                        <a data-once-link id="social-${p.alias}" class="ds-button ${(p.alias == "discord")?then("ds-button--primary", "ds-button--secondary")} ds-button--block" href="${p.loginUrl}"><#if p.alias == "discord" || p.alias == "google"><@layout.icon name=p.alias/></#if><#if p.alias == "discord">${msg("doLogInWithDiscord")}<#elseif p.alias == "google">${msg("doLogInWithGoogle")}<#else>${msg("doLogInWithProvider", p.displayName!p.alias)}</#if></a>
                    </li>
                </#list>
            </ul>
            <p class="kc-login__separator">${msg("loginSeparator")}</p>
        </#if>
        <div id="kc-form">
            <#if realm.password>
                <#assign credentialsError = messagesPerField.existsError('username','password')>
                <form id="kc-form-login" class="ds-stack" onsubmit="login.disabled = true; return true;" action="${url.loginAction}" method="post" novalidate="novalidate">
                    <#if !usernameHidden??>
                        <div class="ds-field">
                            <label for="username" class="ds-field__label"><#if !realm.loginWithEmailAllowed>${msg("username")}<#else>${msg("usernameOrEmail")}</#if></label>
                            <input id="username" class="ds-field__input" name="username" value="${(login.username!'')}" type="text" dir="ltr"
                                   autofocus autocomplete="${(enableWebAuthnConditionalUI?has_content)?then('username webauthn', 'username')}"
                                   aria-describedby="input-error"<#if credentialsError> aria-invalid="true"</#if>/>
                            <@layout.fieldError id="input-error" text=messagesPerField.getFirstError('username','password')/>
                        </div>
                    </#if>

                    <div class="ds-field">
                        <label for="password" class="ds-field__label">${msg("password")}</label>
                        <input id="password" class="ds-field__input" name="password" type="password" dir="ltr" autocomplete="current-password"
                               <#if usernameHidden??>autofocus aria-describedby="input-error"</#if><#if credentialsError> aria-invalid="true"</#if>/>
                        <#if usernameHidden??>
                            <@layout.fieldError id="input-error" text=messagesPerField.getFirstError('username','password')/>
                        </#if>
                    </div>

                    <#if realm.rememberMe && !usernameHidden??>
                        <label class="kc-login__option">
                            <input id="rememberMe" name="rememberMe" type="checkbox"<#if login.rememberMe??> checked</#if>>
                            ${msg("rememberMe")}
                        </label>
                    </#if>

                    <input type="hidden" id="id-hidden-input" name="credentialId" <#if auth.selectedCredential?has_content>value="${auth.selectedCredential}"</#if>/>
                    <div class="ds-stack ds-stack--tight">
                        <button class="ds-button ds-button--primary ds-button--block" name="login" id="kc-login" type="submit">${msg("doLogIn")}</button>
                    </div>

                    <#if realm.resetPasswordAllowed>
                        <p class="kc-login__link"><a href="${url.loginResetCredentialsUrl}">${msg("doForgotPassword")}</a></p>
                    </#if>
                </form>
            </#if>
        </div>
        <@passkeys.conditionalUIData />
    <#elseif section = "info">
        <#if realm.password && realm.registrationAllowed && !registrationDisabled??>
            <p id="kc-registration">${msg("noAccount")} <a href="${url.registrationUrl}">${msg("doRegister")}</a></p>
        </#if>
    </#if>
</@layout.registrationLayout>
